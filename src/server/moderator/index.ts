import { and, asc, desc, eq, gt, inArray, ne, or, sql } from "drizzle-orm";
import { findPostRubric } from "@/lib/post-rubrics";
import { getDb } from "../db/client";
import { type Post, type PostStatus, postChecks, postMessages, postPhotos, posts } from "../db/schema-posts";
import { lockPost } from "../posts/flow";
import { getSettings } from "../settings";
import { aiReady, reviewByClaude } from "./claude";
import { handOver, outcome } from "./outcome";
import { type Draft, type Patch, replyByRules, type Reply, type Review, reviewByRules } from "./rules";

const REPEAT_DAYS = 30;

const STRICTNESS = { ok: 0, fix: 1, editor: 2 } as const;
const stricter = (a: Review["verdict"], b: Review["verdict"]) => (STRICTNESS[a] >= STRICTNESS[b] ? a : b);

/** Тот же текст в другом действующем объявлении: так рассылают спам и обходят очередь. */
async function findRepeat(post: Post): Promise<number | null> {
  const db = await getDb();
  const squeezed = sql`lower(regexp_replace(${posts.text}, '\\s+', ' ', 'g'))`;
  const [same] = await db
    .select({ number: posts.number })
    .from(posts)
    .where(
      and(
        ne(posts.id, post.id),
        eq(squeezed, post.text.replace(/\s+/g, " ").toLowerCase()),
        gt(posts.createdAt, new Date(Date.now() - REPEAT_DAYS * 86_400_000)),
        or(inArray(posts.status, ["needs_author", "in_review", "awaiting_payment"]), and(eq(posts.status, "published"), gt(posts.expiresAt, new Date()))),
      ),
    )
    .orderBy(desc(posts.number))
    .limit(1);
  return same?.number ?? null;
}

/**
 * Проверяет объявление и ставит ему статус.
 * Порядок: правила, затем ИИ. Если ИИ подключён, но не ответил, решает редактор.
 */
export async function moderate(postId: string, message?: string): Promise<PostStatus | null> {
  const db = await getDb();
  const [post] = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
  if (!post) return null;
  const [photoRows, history, settings] = await Promise.all([
    db.select().from(postPhotos).where(eq(postPhotos.postId, postId)).orderBy(asc(postPhotos.sort)),
    db.select().from(postMessages).where(eq(postMessages.postId, postId)).orderBy(asc(postMessages.id)),
    getSettings(),
  ]);
  const photos = photoRows.map((photo) => photo.path);
  // Если в переписку вступил редактор, последнее слово тоже за ним.
  const withEditor = history.some((item) => item.sender === "editor");

  let current = post;
  let reply: Reply | null = null;
  const check = async (): Promise<Review> => {
    const draft: Draft = { ...current, photos: photos.length, hasVideo: Boolean(current.video), repeats: await findRepeat(current) };
    return reviewByRules(draft);
  };

  let review = await check();
  // Ответ автора сначала разбирают правила: цену и ссылку они понимают без ИИ.
  if (message && review.verdict === "fix") {
    const tries = history.filter((item) => item.sender === "reader").length - 1;
    reply = replyByRules(message, { ...current, photos: photos.length, hasVideo: Boolean(current.video) }, review, tries);
    if (reply.patch) {
      current = await applyPatch(current, reply.patch);
      review = await check();
    }
  }

  let engine = "rules";
  let note: string | null = null;
  let tokens: { input: number; output: number } | null = null;

  if (reply?.escalate) {
    review = handOver(review);
  } else if (review.verdict !== "fix" && aiReady()) {
    const ai = await reviewByClaude(current, photos, history);
    if (ai) {
      engine = ai.model;
      note = ai.note;
      tokens = ai.tokens;
      if (message && !reply?.patch) {
        reply = ai.reply;
        if (ai.reply.patch) {
          current = await applyPatch(current, ai.reply.patch);
          // Текст изменился: правила смотрят его ещё раз.
          review = await check();
        }
      }
      // Строже из двух мнений: ИИ не может отменить то, что правила отдали редактору.
      review = { verdict: stricter(review.verdict, ai.review.verdict), items: [...review.items, ...ai.review.items] };
    } else {
      note = "ИИ жауап бермеді, жазбаны өзіңіз қараңыз.";
      review = { ...review, verdict: "editor" };
    }
  }

  // Без ИИ фотографии никто не видел, поэтому такое объявление всегда смотрит редактор.
  const sawEverything = engine !== "rules" || photos.length === 0;
  const auto = review.verdict === "ok" && settings.autoApprove && sawEverything && !withEditor;

  return db.transaction(async (tx) => {
    const locked = await lockPost(tx, postId);
    if (!locked || locked.status === "removed" || locked.status === "rejected") return locked?.status ?? null;
    // Пока шла проверка, автор исправил текст или решил редактор: этот вывод уже не о том объявлении.
    if (locked.updatedAt.getTime() !== current.updatedAt.getTime()) return locked.status;

    const { next, say } = outcome(locked, review, reply, { auto, withEditor });
    await tx.update(posts).set({ ...next, updatedAt: new Date() }).where(eq(posts.id, postId));
    await tx.insert(postChecks).values({ postId, engine, verdict: review.verdict, items: review.items, note, tokens });
    await tx.insert(postMessages).values({ postId, sender: "moderator", textKk: say.kk, textRu: say.ru });
    return next.status;
  });
}

async function applyPatch(post: Post, patch: Patch): Promise<Post> {
  const db = await getDb();
  // Цена есть не в каждом разделе: в письме земляков ей делать нечего.
  const { price: _price, priceNote: _note, ...words } = patch;
  const change = findPostRubric(post.rubric)?.price ? patch : words;
  // Меняем только ту версию, которую читали: правку автора ответ модератора не затрёт.
  const [updated] = await db
    .update(posts)
    .set({ ...change, updatedAt: new Date() })
    .where(and(eq(posts.id, post.id), sql`date_trunc('milliseconds', ${posts.updatedAt}) = ${post.updatedAt.toISOString()}::timestamptz`))
    .returning();
  return updated ?? post;
}
