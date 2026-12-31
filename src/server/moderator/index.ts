import { asc, eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { type Post, type PostStatus, postChecks, postMessages, postPhotos, posts } from "../db/schema-posts";
import { afterApproval, lockPost, pause } from "../posts/flow";
import { getSettings } from "../settings";
import { aiReady, reviewByClaude } from "./claude";
import { type Draft, type Patch, replyByRules, type Reply, type Review, reviewByRules } from "./rules";

const draftOf = (post: Post, photos: number): Draft => ({ ...post, photos, hasVideo: Boolean(post.video) });

const CLOSING = {
  ok: { kk: "Жазбаңыз дайын. Енді мерзімін таңдап, төлеңіз.", ru: "Объявление готово. Выберите срок и оплатите." },
  published: { kk: "Жазбаңыз тексеруден өтіп, сайтқа шықты.", ru: "Объявление проверено и уже на сайте." },
  waiting: { kk: "Ескертуім жоқ. Енді редактор мақұлдайды, содан кейін төлеуге болады.", ru: "Замечаний нет. Теперь одобрит редактор, и можно будет оплатить." },
  editor: { kk: "Жазбаңызды редактор қарайды. Жауабы осында шығады.", ru: "Объявление посмотрит редактор. Ответ появится здесь." },
};

/**
 * Проверяет объявление и ставит ему статус.
 * Порядок: правила, затем ИИ. Если ИИ подключён, но не ответил, решает редактор.
 */
export async function moderate(postId: string, message?: string): Promise<PostStatus | null> {
  const db = await getDb();
  const [post] = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
  if (!post) return null;
  const photos = (await db.select().from(postPhotos).where(eq(postPhotos.postId, postId)).orderBy(asc(postPhotos.sort))).map((photo) => photo.path);

  let current = post;
  let reply: Reply | null = null;

  // Ответ автора сначала разбирают правила: цену и ссылку они понимают без ИИ.
  if (message) {
    const before = reviewByRules(draftOf(current, photos.length));
    if (before.verdict === "fix") {
      reply = replyByRules(message, draftOf(current, photos.length), before);
      current = await applyPatch(current, reply.patch);
    }
  }

  let review: Review = reviewByRules(draftOf(current, photos.length));
  let engine = "rules";
  let note: string | null = null;
  let tokens: { input: number; output: number } | null = null;

  if (review.verdict !== "fix" && aiReady()) {
    const history = await db.select().from(postMessages).where(eq(postMessages.postId, postId)).orderBy(asc(postMessages.id));
    const ai = await reviewByClaude(current, photos, history);
    if (ai) {
      engine = ai.model;
      note = ai.note;
      tokens = ai.tokens;
      if (message && !reply?.patch) {
        reply = ai.reply;
        current = await applyPatch(current, ai.reply.patch);
      }
      // Строже из двух мнений: ИИ не может отменить то, что правила отдали редактору.
      review = {
        verdict: review.verdict === "editor" ? "editor" : ai.review.verdict,
        items: [...review.items, ...ai.review.items],
      };
    } else {
      note = "ИИ жауап бермеді, жазбаны өзіңіз қараңыз.";
      review = { ...review, verdict: "editor" };
    }
  }

  const settings = await getSettings();
  // Без ИИ фотографии никто не видел, поэтому такое объявление всегда смотрит редактор.
  const sawEverything = engine !== "rules" || photos.length === 0;
  const auto = review.verdict === "ok" && settings.autoApprove && sawEverything;

  return db.transaction(async (tx) => {
    const locked = await lockPost(tx, postId);
    if (!locked || locked.status === "removed" || locked.status === "rejected") return locked?.status ?? null;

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
        : review.verdict === "editor"
          ? CLOSING.editor
          : next.status === "published"
            ? CLOSING.published
            : auto
              ? CLOSING.ok
              : CLOSING.waiting;
    // Когда замечание то же самое, что и ответ, повторять его не нужно.
    const lead = reply && reply.kk !== closing.kk ? reply : null;
    await tx.insert(postMessages).values({
      postId,
      sender: "moderator",
      textKk: [lead?.kk, closing.kk].filter(Boolean).join(" "),
      textRu: [lead?.ru, closing.ru].filter(Boolean).join(" "),
    });
    return next.status;
  });
}

async function applyPatch(post: Post, patch?: Patch): Promise<Post> {
  if (!patch) return post;
  const db = await getDb();
  const [updated] = await db.update(posts).set({ ...patch, updatedAt: new Date() }).where(eq(posts.id, post.id)).returning();
  return updated ?? post;
}
