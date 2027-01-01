import type { Post } from "@/server/db/schema-posts";
import { findPostRubric } from "./post-rubrics";

/* Правила жизни объявления без базы и сети. Ими пользуются и сервер, и показательная версия в браузере. */

export const isFree = (rubric: string): boolean => Boolean(findPostRubric(rubric)?.free);

export const secondsLeft = (post: Pick<Post, "expiresAt">, now = new Date()): number =>
  post.expiresAt ? Math.max(0, Math.floor((post.expiresAt.getTime() - now.getTime()) / 1000)) : 0;

export const isLive = (post: Pick<Post, "status" | "expiresAt">, now = new Date()): boolean =>
  post.status === "published" && secondsLeft(post, now) > 0;

/** Оплатить можно одобренное объявление или продлить то, что уже показывали без изменений. В бесплатном разделе платить не за что. */
export const canPay = (post: Pick<Post, "status" | "rubric">): boolean =>
  (post.status === "awaiting_payment" || post.status === "published") && !isFree(post.rubric);

/**
 * Что делать после одобрения: есть неиспользованное время – показать, раздел бесплатный –
 * показать на бесплатный срок, иначе – ждать оплаты.
 */
export function afterApproval(post: Pick<Post, "leftSeconds" | "rubric" | "publishedAt">, now = new Date()) {
  const free = findPostRubric(post.rubric)?.free;
  const seconds = post.leftSeconds > 0 ? post.leftSeconds : free ? free.hours * 3600 : 0;
  if (!seconds) return { status: "awaiting_payment" as const, rejectReason: null };
  return {
    status: "published" as const,
    rejectReason: null,
    // Исправленное объявление возвращается на своё место в ленте, новый срок начинается с новой даты.
    publishedAt: post.leftSeconds > 0 && post.publishedAt ? post.publishedAt : now,
    expiresAt: new Date(now.getTime() + seconds * 1000),
    leftSeconds: 0,
  };
}

/** Снимает с показа, но бережёт оплаченное время. */
export function pause(post: Post, now = new Date()) {
  return { leftSeconds: post.status === "published" ? secondsLeft(post, now) : post.leftSeconds, expiresAt: null, publishedAt: post.publishedAt };
}

/** Слова автору объявления на двух языках. */
export type Words = { kk: string; ru: string };

/** Пришли деньги: что станет с объявлением. null – размещать нечего, деньги нужно вернуть. */
export function afterPayment(post: Post, hours: number, now = new Date()): { change: Partial<Post>; say: Words } | null {
  // Автор поправил текст, пока шёл платёж: время начисляем, оно включится после проверки.
  if (post.status === "needs_author" || post.status === "in_review") {
    return {
      change: { leftSeconds: post.leftSeconds + hours * 3600 },
      say: { kk: "Төлем қабылданды. Жазба тексеруден өткен соң шығады.", ru: "Оплата принята. Объявление выйдет после проверки." },
    };
  }
  // За снятое или отклонённое объявление время не начисляем.
  if (!canPay(post)) return null;
  const live = isLive(post, now);
  return {
    change: {
      status: "published",
      publishedAt: live ? post.publishedAt : now,
      expiresAt: new Date(now.getTime() + ((live ? secondsLeft(post, now) : 0) + hours * 3600) * 1000),
      updatedAt: now,
    },
    say: { kk: "Төлем өтті, жазбаңыз сайтта тұр.", ru: "Оплата прошла, объявление на сайте." },
  };
}

/** Деньги вернули: вместе с ними уходит и оплаченное ими время. */
export function afterRefund(post: Post, hours: number, now = new Date()): Partial<Post> {
  const live = isLive(post, now);
  const left = (live ? secondsLeft(post, now) : post.leftSeconds) - hours * 3600;
  if (!live) return post.leftSeconds > 0 ? { leftSeconds: Math.max(0, left) } : {};
  return left > 0
    ? { expiresAt: new Date(now.getTime() + left * 1000), updatedAt: now }
    : { status: "awaiting_payment", expiresAt: null, leftSeconds: 0, updatedAt: now };
}

export type Decision = "approve" | "ask" | "reject" | "remove" | "reply";

/** Решение редактора: новое состояние объявления и слова автору. Ответ на вопрос состояния не меняет. */
export function afterDecision(post: Post, decision: Exclude<Decision, "reply">, message: string, now = new Date()): { change: Partial<Post>; say: Words | null } {
  const kept = pause(post, now);
  if (decision === "ask") return { change: { ...kept, status: "needs_author", removedBy: null, rejectReason: null }, say: null };
  if (decision !== "approve") {
    return { change: { ...kept, status: decision === "reject" ? "rejected" : "removed", removedBy: decision === "remove" ? "editor" : null, rejectReason: message || null }, say: null };
  }
  // Уже на сайте или уже одобрено: менять нечего.
  if (isLive(post, now) || post.status === "awaiting_payment") return { change: {}, say: null };
  const change = { ...kept, ...afterApproval({ ...post, leftSeconds: kept.leftSeconds }, now), removedBy: null };
  return {
    change,
    say:
      change.status === "published"
        ? { kk: "Редактор мақұлдады, жазбаңыз сайтта тұр.", ru: "Редактор одобрил, объявление на сайте." }
        : { kk: "Редактор мақұлдады. Енді мерзімін таңдап, төлеңіз.", ru: "Редактор одобрил. Выберите срок и оплатите." },
  };
}
