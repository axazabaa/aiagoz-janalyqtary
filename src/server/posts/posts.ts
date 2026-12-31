import { and, asc, count, desc, eq, gt, ilike, inArray, isNull, or, type SQL, sql } from "drizzle-orm";
import type { PostRubricSlug } from "@/lib/post-rubrics";
import { type Actor, assertCan, isEditor } from "../auth/permissions";
import { getDb } from "../db/client";
import { auditLog } from "../db/schema";
import { orders, type Post, type PostPhoto, postChecks, postMessages, postPhotos, postReports, posts, type Reader, readers, uploads } from "../db/schema-posts";
import { moderate } from "../moderator";
import { afterApproval, isLive, lockPost, pause } from "./flow";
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

export type PostFilter = { rubric?: PostRubricSlug; not?: PostRubricSlug; query?: string; limit?: number; offset?: number };

export async function listLivePosts(filter: PostFilter = {}): Promise<PostCard[]> {
  const db = await getDb();
  const where: (SQL | undefined)[] = [live()];
  if (filter.rubric) where.push(eq(posts.rubric, filter.rubric));
  if (filter.not) where.push(sql`${posts.rubric} <> ${filter.not}`);
  for (const word of (filter.query ?? "").trim().slice(0, 60).split(/\s+/).filter(Boolean).slice(0, 5)) {
    const pattern = `%${word.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    where.push(or(ilike(posts.title, pattern), ilike(posts.text, pattern), ilike(posts.place, pattern)));
  }
  const rows = await db
    .select()
    .from(posts)
    .where(and(...where))
    .orderBy(asc(posts.isSample), desc(posts.publishedAt))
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

export async function reportPost(number: number, reason: string): Promise<void> {
  const db = await getDb();
  const [post] = await db.select({ id: posts.id }).from(posts).where(eq(posts.number, number)).limit(1);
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
  const db = await getDb();
  const [today] = await db.select({ n: count() }).from(posts).where(and(eq(posts.readerId, reader.id), gt(posts.createdAt, new Date(Date.now() - 86_400_000))));
  if ((today?.n ?? 0) >= POSTS_PER_DAY) throw new PostError("limit");
  await checkFiles(reader, input);

  const { photos, ...fields } = input;
  const post = await db.transaction(async (tx) => {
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

export async function updatePost(reader: Reader, number: number, input: PostInput): Promise<void> {
  await checkFiles(reader, input);
  const db = await getDb();
  const { photos, ...fields } = input;
  const id = await db.transaction(async (tx) => {
    const [mine] = await tx.select({ id: posts.id }).from(posts).where(and(eq(posts.number, number), eq(posts.readerId, reader.id))).limit(1);
    const post = mine && (await lockPost(tx, mine.id));
    if (!post || !EDITABLE.includes(post.status)) throw new PostError("state");
    // Изменённый текст снова проверяется. Оплаченное время на паузе и не сгорает.
    await tx.update(posts).set({ ...fields, ...pause(post), status: "in_review", updatedAt: new Date() }).where(eq(posts.id, post.id));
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
  } else {
    await db.insert(postMessages).values({ postId: post.id, sender: "moderator", textKk: "Хабарыңызды редактор көреді.", textRu: "Ваше сообщение увидит редактор." });
  }
}

export async function removeMine(reader: Reader, number: number): Promise<void> {
  const db = await getDb();
  await db
    .update(posts)
    .set({ status: "removed", updatedAt: new Date() })
    .where(and(eq(posts.number, number), eq(posts.readerId, reader.id)));
}

export async function listMine(reader: Reader) {
  const db = await getDb();
  const rows = await db.select().from(posts).where(eq(posts.readerId, reader.id)).orderBy(desc(posts.updatedAt)).limit(100);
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

/* ---------- Редакция ---------- */

export async function deskCounts() {
  const db = await getDb();
  const [[review], [claimed], [reports]] = await Promise.all([
    db.select({ n: count() }).from(posts).where(eq(posts.status, "in_review")),
    db.select({ n: count() }).from(orders).where(inArray(orders.status, ["claimed", "refund_due"])),
    db.select({ n: count() }).from(postReports).where(isNull(postReports.resolvedAt)),
  ]);
  return { posts: (review?.n ?? 0) + (reports?.n ?? 0), payments: claimed?.n ?? 0 };
}

export async function listPostsForDesk(actor: Actor, view: "review" | "live" | "all") {
  assertCan(isEditor(actor));
  const db = await getDb();
  const reports = await db.select({ postId: postReports.postId, n: count() }).from(postReports).where(isNull(postReports.resolvedAt)).groupBy(postReports.postId);
  const reported = reports.map((row) => row.postId);
  const where =
    view === "live" ? live() : view === "review" ? or(eq(posts.status, "in_review"), reported.length ? inArray(posts.id, reported) : undefined) : undefined;
  const rows = await db.select().from(posts).where(where).orderBy(view === "review" ? asc(posts.updatedAt) : desc(posts.updatedAt)).limit(200);
  const photos = await photosOf(rows.map((row) => row.id));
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

export type Decision = "approve" | "ask" | "reject" | "remove";

export async function decide(actor: Actor, number: number, decision: Decision, message: string): Promise<void> {
  assertCan(isEditor(actor));
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [found] = await tx.select({ id: posts.id }).from(posts).where(eq(posts.number, number)).limit(1);
    const post = found && (await lockPost(tx, found.id));
    if (!post) return;
    const now = new Date();
    const kept = pause(post, now);

    let change: Partial<Post>;
    let said: { kk: string; ru: string } | null = null;
    if (decision === "approve") {
      if (isLive(post, now)) {
        change = {};
      } else {
        change = { ...kept, ...afterApproval({ ...post, leftSeconds: kept.leftSeconds }, now) };
        said =
          change.status === "published"
            ? { kk: "Редактор мақұлдады, жазбаңыз сайтта тұр.", ru: "Редактор одобрил, объявление на сайте." }
            : { kk: "Редактор мақұлдады. Енді мерзімін таңдап, төлеңіз.", ru: "Редактор одобрил. Выберите срок и оплатите." };
      }
    } else if (decision === "ask") {
      change = { ...kept, status: "needs_author" };
    } else {
      change = { ...kept, status: decision === "reject" ? "rejected" : "removed", rejectReason: message || null };
    }

    await tx.update(posts).set({ ...change, updatedAt: now }).where(eq(posts.id, post.id));
    await tx.update(postReports).set({ resolvedAt: now }).where(and(eq(postReports.postId, post.id), isNull(postReports.resolvedAt)));
    if (message) await tx.insert(postMessages).values({ postId: post.id, sender: "editor", textKk: message });
    else if (said) await tx.insert(postMessages).values({ postId: post.id, sender: "moderator", textKk: said.kk, textRu: said.ru });
    await tx.insert(auditLog).values({ userId: actor.id, action: `post:${decision}`, entity: "post", entityId: post.id, meta: { number, message } });
  });
}

export async function removeSamples(actor: Actor): Promise<void> {
  assertCan(isEditor(actor));
  const db = await getDb();
  await db.delete(posts).where(eq(posts.isSample, true));
}

export async function setReaderBlocked(actor: Actor, readerId: string, blocked: boolean): Promise<void> {
  assertCan(isEditor(actor));
  const db = await getDb();
  await db.update(readers).set({ isBlocked: blocked }).where(eq(readers.id, readerId));
  await db.insert(auditLog).values({ userId: actor.id, action: blocked ? "block" : "unblock", entity: "reader", entityId: readerId });
}
