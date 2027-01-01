import { and, asc, count, desc, eq, gt, ilike, inArray, isNotNull, isNull, lt, or, type SQL, sql } from "drizzle-orm";
import { findPostRubric, type PostRubricSlug } from "@/lib/post-rubrics";
import { type Actor, assertCan, isEditor } from "../auth/permissions";
import { getDb } from "../db/client";
import { auditLog } from "../db/schema";
import { orders, type Post, type PostPhoto, postChecks, postMessages, postPhotos, postReports, posts, type Reader, readers, uploads } from "../db/schema-posts";
import { removeMedia } from "../media";
import { moderate } from "../moderator";
import { afterApproval, isFree, isLive, lockPost, pause, type Tx } from "./flow";
import type { PostInput } from "./validation";

export const POSTS_PER_DAY = 10;

export type PostCard = {
  number: number;
  rubric: string;
  title: string;
  text: string;
  price: number | null;
  priceNote: string | null;
  place: string | null;
  contactName: string;
  hasPhone: boolean;
  sourceUrl: string | null;
  video: string | null;
  photos: { path: string; credit: string | null }[];
  publishedAt: Date;
  expiresAt: Date;
  views: number;
  isSample: boolean;
};

const live = () => and(eq(posts.status, "published"), gt(posts.expiresAt, new Date()));

async function photosOf(ids: string[]): Promise<Map<string, PostPhoto[]>> {
  const map = new Map<string, PostPhoto[]>();
  if (!ids.length) return map;
  const db = await getDb();
  for (const photo of await db.select().from(postPhotos).where(inArray(postPhotos.postId, ids)).orderBy(asc(postPhotos.sort))) {
    map.set(photo.postId, [...(map.get(photo.postId) ?? []), photo]);
  }
  return map;
}

/** Наружу уходит только это: телефон отдаёт отдельный запрос по нажатию кнопки. */
const toCard = (post: Post, photos: PostPhoto[] = []): PostCard => ({
  number: post.number,
  rubric: post.rubric,
  title: post.title,
  text: post.text,
  price: post.price,
  priceNote: post.priceNote,
  place: post.place,
  contactName: post.contactName,
  hasPhone: Boolean(post.contactPhone),
  sourceUrl: post.sourceUrl,
  video: post.video,
  photos: photos.map(({ path, credit }) => ({ path, credit })),
  publishedAt: post.publishedAt ?? post.createdAt,
  expiresAt: post.expiresAt ?? post.createdAt,
  views: post.views,
  isSample: post.isSample,
});

export type PostFilter = { rubric?: PostRubricSlug; query?: string; limit?: number; offset?: number };

export async function listLivePosts(filter: PostFilter = {}): Promise<PostCard[]> {
  const db = await getDb();
  const where: (SQL | undefined)[] = [live()];
  if (filter.rubric) where.push(eq(posts.rubric, filter.rubric));
  for (const word of (filter.query ?? "").trim().slice(0, 60).split(/\s+/).filter(Boolean).slice(0, 5)) {
    const pattern = `%${word.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    where.push(or(ilike(posts.title, pattern), ilike(posts.text, pattern), ilike(posts.place, pattern)));
  }
  const rows = await db
    .select()
    .from(posts)
    .where(and(...where))
    .orderBy(asc(posts.isSample), desc(posts.publishedAt), desc(posts.number))
    .limit(Math.min(filter.limit ?? 24, 100))
    .offset(filter.offset ?? 0);
  const photos = await photosOf(rows.map((row) => row.id));
  return rows.map((row) => toCard(row, photos.get(row.id)));
}

export async function getLivePost(number: number): Promise<PostCard | null> {
  const db = await getDb();
  const [post] = await db.select().from(posts).where(and(eq(posts.number, number), live())).limit(1);
  return post ? toCard(post, (await photosOf([post.id])).get(post.id)) : null;
}

/**
 * Объявление было на сайте, но срок вышел или его сняли. Тому, кто пришёл по старой ссылке,
 * показываем это, а не «страницы нет». Самого текста наружу уже не отдаём.
 */
export async function findPastPost(number: number): Promise<{ rubric: PostRubricSlug } | null> {
  const db = await getDb();
  const [post] = await db
    .select({ rubric: posts.rubric })
    .from(posts)
    .where(and(eq(posts.number, number), isNotNull(posts.publishedAt)))
    .limit(1);
  const rubric = post && findPostRubric(post.rubric)?.slug;
  return rubric ? { rubric } : null;
}

export async function countView(number: number): Promise<void> {
  const db = await getDb();
  await db.update(posts).set({ views: sql`${posts.views} + 1` }).where(and(eq(posts.number, number), live()));
}

export async function revealPhone(number: number): Promise<string | null> {
  const db = await getDb();
  const [row] = await db
    .update(posts)
    .set({ phoneViews: sql`${posts.phoneViews} + 1` })
    .where(and(eq(posts.number, number), live()))
    .returning({ phone: posts.contactPhone });
  return row?.phone ?? null;
}

/** Жаловаться можно на то, что сейчас видно на сайте. */
export async function reportPost(number: number, reason: string): Promise<void> {
  const db = await getDb();
  const [post] = await db.select({ id: posts.id }).from(posts).where(and(eq(posts.number, number), live())).limit(1);
  if (post) await db.insert(postReports).values({ postId: post.id, reason: reason.slice(0, 500) });
}

/* ---------- Автор ---------- */

export class PostError extends Error {
  constructor(readonly reason: "limit" | "files" | "state") {
    super(reason);
  }
}

async function checkFiles(reader: Reader, input: PostInput): Promise<void> {
  const files = [...input.photos, ...(input.video ? [input.video] : [])];
  if (!files.length) return;
  const db = await getDb();
  const [own] = await db.select({ n: count() }).from(uploads).where(and(eq(uploads.readerId, reader.id), inArray(uploads.path, files)));
  if ((own?.n ?? 0) !== new Set(files).size) throw new PostError("files");
}

export async function createPost(reader: Reader, input: PostInput): Promise<number> {
  await checkFiles(reader, input);
  const db = await getDb();
  const { photos, ...fields } = input;
  const post = await db.transaction(async (tx) => {
    // Строку читателя держим до конца: два быстрых нажатия не обойдут дневной лимит.
    await tx.select({ id: readers.id }).from(readers).where(eq(readers.id, reader.id)).for("update");
    const [today] = await tx.select({ n: count() }).from(posts).where(and(eq(posts.readerId, reader.id), gt(posts.createdAt, new Date(Date.now() - 86_400_000))));
    if ((today?.n ?? 0) >= POSTS_PER_DAY) throw new PostError("limit");
    const [created] = await tx.insert(posts).values({ ...fields, readerId: reader.id, status: "in_review" }).returning();
    if (!created) throw new Error("Жазба сақталмады.");
    if (photos.length) await tx.insert(postPhotos).values(photos.map((path, sort) => ({ postId: created.id, path, sort })));
    if (!reader.name) await tx.update(readers).set({ name: input.contactName }).where(eq(readers.id, reader.id));
    return created;
  });
  await moderate(post.id);
  return post.number;
}

const EDITABLE: Post["status"][] = ["needs_author", "in_review", "awaiting_payment", "published"];

/**
 * Сколько времени остаётся, если объявление перенесли в другой раздел. Бесплатные дни земляков
 * в платный раздел не переходят, сохраняется только то, за что заплачено.
 */
async function timeAfterMove(tx: Tx, post: Post, rubric: string, left: number): Promise<number> {
  if (!left || !isFree(post.rubric) || isFree(rubric)) return left;
  const [paid] = await tx
    .select({ hours: sql<number>`coalesce(sum(${orders.hours}), 0)::int` })
    .from(orders)
    .where(and(eq(orders.postId, post.id), eq(orders.status, "paid")));
  return Math.min(left, (paid?.hours ?? 0) * 3600);
}

export async function updatePost(reader: Reader, number: number, input: PostInput): Promise<void> {
  await checkFiles(reader, input);
  const db = await getDb();
  const { photos, ...fields } = input;
  const id = await db.transaction(async (tx) => {
    const [mine] = await tx.select({ id: posts.id }).from(posts).where(and(eq(posts.number, number), eq(posts.readerId, reader.id))).limit(1);
    const post = mine && (await lockPost(tx, mine.id));
    if (!post || !EDITABLE.includes(post.status)) throw new PostError("state");
    // Изменённый текст снова проверяется. Оплаченное время на паузе и не сгорает.
    const kept = pause(post);
    const leftSeconds = await timeAfterMove(tx, post, input.rubric, kept.leftSeconds);
    await tx.update(posts).set({ ...fields, ...kept, leftSeconds, status: "in_review", updatedAt: new Date() }).where(eq(posts.id, post.id));
    await tx.delete(postPhotos).where(eq(postPhotos.postId, post.id));
    if (photos.length) await tx.insert(postPhotos).values(photos.map((path, sort) => ({ postId: post.id, path, sort })));
    return post.id;
  });
  await moderate(id);
}

export async function sendReply(reader: Reader, number: number, message: string): Promise<void> {
  const db = await getDb();
  const [post] = await db.select().from(posts).where(and(eq(posts.number, number), eq(posts.readerId, reader.id))).limit(1);
  if (!post || post.status === "rejected" || post.status === "removed") throw new PostError("state");
  await db.insert(postMessages).values({ postId: post.id, sender: "reader", textKk: message });
  if (post.status === "needs_author") {
    await moderate(post.id, message);
    return;
  }
  // Модератор своё сказал, поэтому сообщение встаёт в очередь к редактору.
  if (!post.askedAt) {
    await db.insert(postMessages).values({ postId: post.id, sender: "moderator", textKk: "Хабарыңызды редактор көреді, жауабы осында шығады.", textRu: "Ваше сообщение увидит редактор, ответ появится здесь." });
  }
  await db.update(posts).set({ askedAt: new Date() }).where(eq(posts.id, post.id));
}

/** Письмо земляка можно показать ещё один бесплатный срок. Текст при этом проверяется заново. */
export async function renewFree(reader: Reader, number: number): Promise<void> {
  const db = await getDb();
  const id = await db.transaction(async (tx) => {
    const [mine] = await tx.select({ id: posts.id }).from(posts).where(and(eq(posts.number, number), eq(posts.readerId, reader.id))).limit(1);
    const post = mine && (await lockPost(tx, mine.id));
    if (!post || post.status !== "published" || isLive(post) || !isFree(post.rubric)) throw new PostError("state");
    await tx.update(posts).set({ status: "in_review", expiresAt: null, leftSeconds: 0, updatedAt: new Date() }).where(eq(posts.id, post.id));
    return post.id;
  });
  await moderate(id);
}

export async function removeMine(reader: Reader, number: number): Promise<void> {
  const db = await getDb();
  await db
    .update(posts)
    .set({ status: "removed", removedBy: "reader", askedAt: null, updatedAt: new Date() })
    .where(and(eq(posts.number, number), eq(posts.readerId, reader.id), inArray(posts.status, EDITABLE)));
}

export async function listMine(reader: Reader) {
  const db = await getDb();
  const rows = await db.select().from(posts).where(eq(posts.readerId, reader.id)).orderBy(desc(posts.updatedAt)).limit(200);
  const photos = await photosOf(rows.map((row) => row.id));
  return rows.map((post) => ({ post, photo: photos.get(post.id)?.[0]?.path ?? null }));
}

export async function getMine(reader: Reader, number: number) {
  const db = await getDb();
  const [post] = await db.select().from(posts).where(and(eq(posts.number, number), eq(posts.readerId, reader.id))).limit(1);
  if (!post) return null;
  const [photos, messages, bills] = await Promise.all([
    photosOf([post.id]),
    db.select().from(postMessages).where(eq(postMessages.postId, post.id)).orderBy(asc(postMessages.id)),
    db.select().from(orders).where(eq(orders.postId, post.id)).orderBy(desc(orders.createdAt)),
  ]);
  return { post, photos: photos.get(post.id) ?? [], messages, orders: bills };
}

export async function getMyPostById(reader: Reader, id: string): Promise<Post | null> {
  const db = await getDb();
  const [post] = await db.select().from(posts).where(and(eq(posts.id, id), eq(posts.readerId, reader.id))).limit(1);
  return post ?? null;
}

/* ---------- Редакция ---------- */

const openReports = () => sql`exists (select 1 from ${postReports} where ${postReports.postId} = ${posts.id} and ${postReports.resolvedAt} is null)`;
/** Ждёт редактора: новое объявление, жалоба или вопрос читателя. */
const needsEditor = () => or(eq(posts.status, "in_review"), isNotNull(posts.askedAt), openReports());

export async function deskCounts() {
  const db = await getDb();
  const [[waiting], [money]] = await Promise.all([
    db.select({ n: count() }).from(posts).where(needsEditor()),
    db.select({ n: count() }).from(orders).where(inArray(orders.status, ["claimed", "refund_due"])),
  ]);
  return { posts: waiting?.n ?? 0, payments: money?.n ?? 0 };
}

export const DESK_PAGE = 50;

export async function listPostsForDesk(actor: Actor, view: "review" | "live" | "all", filter: { query?: string; page?: number } = {}) {
  assertCan(isEditor(actor));
  const db = await getDb();
  const where: (SQL | undefined)[] = [view === "live" ? live() : view === "review" ? needsEditor() : undefined];
  const query = (filter.query ?? "").trim().slice(0, 60);
  if (query) {
    const pattern = `%${query.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    const digits = query.replace(/\D/g, "");
    where.push(
      or(
        ilike(posts.title, pattern),
        ilike(posts.text, pattern),
        ilike(posts.contactName, pattern),
        digits && digits.length < 10 ? eq(posts.number, Number(digits)) : undefined,
        digits.length >= 7 ? ilike(posts.contactPhone, `%${digits.slice(-7)}%`) : undefined,
      ),
    );
  }
  const rows = await db
    .select()
    .from(posts)
    .where(and(...where))
    .orderBy(view === "review" ? asc(posts.updatedAt) : desc(posts.updatedAt))
    .limit(DESK_PAGE + 1)
    .offset(((filter.page ?? 1) - 1) * DESK_PAGE);
  const ids = rows.map((row) => row.id);
  const [photos, reports] = await Promise.all([
    photosOf(ids),
    ids.length
      ? db.select({ postId: postReports.postId, n: count() }).from(postReports).where(and(inArray(postReports.postId, ids), isNull(postReports.resolvedAt))).groupBy(postReports.postId)
      : [],
  ]);
  return rows.map((post) => ({ post, photo: photos.get(post.id)?.[0]?.path ?? null, reports: reports.find((row) => row.postId === post.id)?.n ?? 0 }));
}

export async function getPostForDesk(actor: Actor, number: number) {
  assertCan(isEditor(actor));
  const db = await getDb();
  const [row] = await db
    .select({ post: posts, reader: readers })
    .from(posts)
    .leftJoin(readers, eq(readers.id, posts.readerId))
    .where(eq(posts.number, number))
    .limit(1);
  if (!row) return null;
  const [photos, messages, checks, reports, bills] = await Promise.all([
    photosOf([row.post.id]),
    db.select().from(postMessages).where(eq(postMessages.postId, row.post.id)).orderBy(asc(postMessages.id)),
    db.select().from(postChecks).where(eq(postChecks.postId, row.post.id)).orderBy(desc(postChecks.id)).limit(5),
    db.select().from(postReports).where(and(eq(postReports.postId, row.post.id), isNull(postReports.resolvedAt))),
    db.select().from(orders).where(eq(orders.postId, row.post.id)).orderBy(desc(orders.createdAt)),
  ]);
  return { ...row, photos: photos.get(row.post.id) ?? [], messages, checks, reports, orders: bills };
}

export type Decision = "approve" | "ask" | "reject" | "remove" | "reply";
/** stale – пока редактор читал, объявление изменилось; gone – автор снял его сам. */
export type DecisionResult = "done" | "stale" | "gone";

/**
 * Решение редактора. seen – версия, которую он видел на экране: одобрить текст,
 * который автор успел подменить, нельзя.
 */
export async function decide(actor: Actor, number: number, decision: Decision, message: string, seen?: number): Promise<DecisionResult> {
  assertCan(isEditor(actor));
  const db = await getDb();
  return db.transaction(async (tx): Promise<DecisionResult> => {
    const [found] = await tx.select({ id: posts.id }).from(posts).where(eq(posts.number, number)).limit(1);
    const post = found && (await lockPost(tx, found.id));
    if (!post || (post.status === "removed" && post.removedBy === "reader")) return "gone";
    if (decision !== "reply" && seen !== undefined && post.updatedAt.getTime() !== seen) return "stale";

    const now = new Date();
    const log = () => tx.insert(auditLog).values({ userId: actor.id, action: `post:${decision}`, entity: "post", entityId: post.id, meta: { number, message } });

    // Ответ на вопрос: объявление остаётся там, где было.
    if (decision === "reply") {
      await tx.insert(postMessages).values({ postId: post.id, sender: "editor", textKk: message });
      await tx.update(posts).set({ askedAt: null }).where(eq(posts.id, post.id));
      await log();
      return "done";
    }

    const kept = pause(post, now);
    let change: Partial<Post> = {};
    let said: { kk: string; ru: string } | null = null;
    if (decision === "approve") {
      if (!isLive(post, now) && post.status !== "awaiting_payment") {
        change = { ...kept, ...afterApproval({ ...post, leftSeconds: kept.leftSeconds }, now), removedBy: null };
        said =
          change.status === "published"
            ? { kk: "Редактор мақұлдады, жазбаңыз сайтта тұр.", ru: "Редактор одобрил, объявление на сайте." }
            : { kk: "Редактор мақұлдады. Енді мерзімін таңдап, төлеңіз.", ru: "Редактор одобрил. Выберите срок и оплатите." };
      }
    } else if (decision === "ask") {
      change = { ...kept, status: "needs_author", removedBy: null, rejectReason: null };
    } else {
      change = { ...kept, status: decision === "reject" ? "rejected" : "removed", removedBy: decision === "remove" ? "editor" : null, rejectReason: message || null };
    }

    await tx.update(posts).set({ ...change, askedAt: null, updatedAt: now }).where(eq(posts.id, post.id));
    await tx.update(postReports).set({ resolvedAt: now }).where(and(eq(postReports.postId, post.id), isNull(postReports.resolvedAt)));
    if (message) await tx.insert(postMessages).values({ postId: post.id, sender: "editor", textKk: message });
    if (said) await tx.insert(postMessages).values({ postId: post.id, sender: "moderator", textKk: said.kk, textRu: said.ru });
    await log();
    return "done";
  });
}

export async function removeSamples(actor: Actor): Promise<void> {
  assertCan(isEditor(actor));
  const db = await getDb();
  await db.transaction(async (tx) => {
    const gone = await tx.delete(posts).where(eq(posts.isSample, true)).returning({ id: posts.id });
    await tx.insert(auditLog).values({ userId: actor.id, action: "post:samples", entity: "post", meta: { removed: gone.length } });
  });
}

export async function setReaderBlocked(actor: Actor, readerId: string, blocked: boolean): Promise<void> {
  assertCan(isEditor(actor));
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.update(readers).set({ isBlocked: blocked }).where(eq(readers.id, readerId));
    await tx.insert(auditLog).values({ userId: actor.id, action: blocked ? "block" : "unblock", entity: "reader", entityId: readerId });
  });
}

/** Файлы, которые загрузили, но так и не приложили к объявлению. Двух дней на раздумья хватит. */
export async function cleanUploads(): Promise<number> {
  const db = await getDb();
  const lost = await db
    .delete(uploads)
    .where(
      and(
        lt(uploads.createdAt, new Date(Date.now() - 2 * 86_400_000)),
        sql`not exists (select 1 from ${postPhotos} where ${postPhotos.path} = ${uploads.path})`,
        sql`not exists (select 1 from ${posts} where ${posts.video} = ${uploads.path})`,
      ),
    )
    .returning({ path: uploads.path });
  await removeMedia(lost.map((file) => file.path));
  return lost.length;
}
