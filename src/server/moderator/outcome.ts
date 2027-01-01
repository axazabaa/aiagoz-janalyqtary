import { afterApproval, isFree, pause, type Words } from "@/lib/post-flow";
import type { Post } from "../db/schema-posts";
import type { Reply, Review } from "./rules";

/* Чем заканчивается проверка. Ни базы, ни сети: этим же пользуется показательная версия в браузере. */

const CLOSING = {
  ok: { kk: "Жазбаңыз дайын. Енді мерзімін таңдап, төлеңіз.", ru: "Объявление готово. Выберите срок и оплатите." },
  published: { kk: "Жазбаңыз тексеруден өтіп, сайтқа шықты.", ru: "Объявление проверено и уже на сайте." },
  waiting: { kk: "Ескертуім жоқ. Енді редактор мақұлдайды, содан кейін төлеуге болады.", ru: "Замечаний нет. Теперь одобрит редактор, и можно будет оплатить." },
  /** Платить не за что: раздел бесплатный или время уже оплачено. */
  waitingPaid: { kk: "Ескертуім жоқ. Редактор мақұлдаған соң жазба бірден шығады.", ru: "Замечаний нет. Объявление выйдет сразу, как только его одобрит редактор." },
  editor: { kk: "Жазбаңызды редактор қарайды. Жауабы осында шығады.", ru: "Объявление посмотрит редактор. Ответ появится здесь." },
};

/** Автор с модератором не договорились: всё, что мешало, становится вопросом редактору. */
export const handOver = (review: Review): Review => ({
  verdict: "editor",
  items: [
    ...review.items.map((item) => (item.level === "fix" ? { ...item, level: "editor" as const } : item)),
    { id: "talk", level: "editor", kk: "Автор мен модератор келісе алмады, хат алмасуды оқыңыз.", ru: "Автор и модератор не договорились, прочитайте переписку." },
  ],
});

/** Новое состояние объявления и слова автору. auto – редактор не нужен, withEditor – он уже вступил в переписку. */
export function outcome(post: Post, review: Review, reply: Reply | null, { auto, withEditor }: { auto: boolean; withEditor: boolean }) {
  const kept = pause(post);
  const next =
    review.verdict === "fix"
      ? { ...kept, status: "needs_author" as const }
      : auto
        ? { ...kept, ...afterApproval({ ...post, leftSeconds: kept.leftSeconds }) }
        : { ...kept, status: "in_review" as const };

  const blocking = review.items.filter((item) => item.level === "fix");
  const closing: Words =
    review.verdict === "fix"
      ? { kk: blocking.map((item) => item.kk).join(" "), ru: blocking.map((item) => item.ru).join(" ") }
      : review.verdict === "editor" || (withEditor && !auto)
        ? CLOSING.editor
        : next.status === "published"
          ? CLOSING.published
          : auto
            ? CLOSING.ok
            : kept.leftSeconds > 0 || isFree(post.rubric)
              ? CLOSING.waitingPaid
              : CLOSING.waiting;
  // Когда замечание то же самое, что и ответ, повторять его не нужно.
  const lead = reply && reply.kk !== closing.kk ? reply : null;
  const words = (lang: keyof Words) => [lead?.[lang], reply?.escalate ? "" : closing[lang]].filter(Boolean).join(" ");
  return { next, say: { kk: words("kk"), ru: words("ru") } };
}
