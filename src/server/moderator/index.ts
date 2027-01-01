import { and, asc, desc, eq, gt, inArray, ne, or, sql } from "drizzle-orm";
import { findPostRubric } from "@/lib/post-rubrics";
import { getDb } from "../db/client";
import { type Post, type PostStatus, postChecks, postMessages, postPhotos, posts } from "../db/schema-posts";
import { afterApproval, isFree, lockPost, pause } from "../posts/flow";
import { getSettings } from "../settings";
import { aiReady, reviewByClaude } from "./claude";
import { type Draft, type Patch, replyByRules, type Reply, type Review, reviewByRules } from "./rules";

const REPEAT_DAYS = 30;

const CLOSING = {
  ok: { kk: "Жазбаңыз дайын. Енді мерзімін таңдап, төлеңіз.", ru: "Объявление готово. Выберите срок и оплатите." },
  published: { kk: "Жазбаңыз тексеруден өтіп, сайтқа шықты.", ru: "Объявление проверено и уже на сайте." },
  waiting: { kk: "Ескертуім жоқ. Енді редактор мақұлдайды, содан кейін төлеуге болады.", ru: "Замечаний нет. Теперь одобрит редактор, и можно будет оплатить." },
  /** Платить не за что: раздел бесплатный или время уже оплачено. */
  waitingPaid: { kk: "Ескертуім жоқ. Редактор мақұлдаған соң жазба бірден шығады.", ru: "Замечаний нет. Объявление выйдет сразу, как только его одобрит редактор." },
  editor: { kk: "Жазбаңызды редактор қарайды. Жауабы осында шығады.", ru: "Объявление посмотрит редактор. Ответ появится здесь." },
};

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
    review = {
      verdict: "editor",
      items: [
        ...review.items.map((item) => (item.level === "fix" ? { ...item, level: "editor" as const } : item)),
        { id: "talk", level: "editor", kk: "Автор мен модератор келісе алмады, хат алмасуды оқыңыз.", ru: "Автор и модератор не договорились, прочитайте переписку." },
      ],
    };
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

    const kept = pause(locked);
    const next =
      review.verdict === "fix"
        ? { ...kept, status: "needs_author" as const }
        : auto
          ? { ...kept, ...afterApproval({ ...locked, leftSeconds: kept.leftSeconds }) }
          : { ...kept, status: "in_review" as const };
    await tx.update(posts).set({ ...next, updatedAt: new Date() }).where(eq(posts.id, postId));
    await tx.insert(postChecks).values({ postId, engine, verdict: review.verdict, items: review.items, note, tokens });

    const blocking = review.items.filter((item) => item.level === "fix");
    const closing =
      review.verdict === "fix"
        ? { kk: blocking.map((item) => item.kk).join(" "), ru: blocking.map((item) => item.ru).join(" ") }
        : review.verdict === "editor" || (withEditor && !auto)
          ? CLOSING.editor
          : next.status === "published"
            ? CLOSING.published
            : auto
              ? CLOSING.ok
              : kept.leftSeconds > 0 || isFree(locked.rubric)
                ? CLOSING.waitingPaid
                : CLOSING.waiting;
    // Когда замечание то же самое, что и ответ, повторять его не нужно.
    const lead = reply && reply.kk !== closing.kk ? reply : null;
    await tx.insert(postMessages).values({
      postId,
      sender: "moderator",
      textKk: [lead?.kk, reply?.escalate ? "" : closing.kk].filter(Boolean).join(" "),
      textRu: [lead?.ru, reply?.escalate ? "" : closing.ru].filter(Boolean).join(" "),
    });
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
