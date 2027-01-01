import { eq } from "drizzle-orm";
import { findPostRubric } from "@/lib/post-rubrics";
import type { Db } from "../db/client";
import { type Post, posts } from "../db/schema-posts";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export const isFree = (rubric: string): boolean => Boolean(findPostRubric(rubric)?.free);

export const secondsLeft = (post: Pick<Post, "expiresAt">, now = new Date()): number =>
  post.expiresAt ? Math.max(0, Math.floor((post.expiresAt.getTime() - now.getTime()) / 1000)) : 0;

export const isLive = (post: Pick<Post, "status" | "expiresAt">, now = new Date()): boolean =>
  post.status === "published" && secondsLeft(post, now) > 0;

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

/** Строку объявления блокируем до конца операции: два платежа разом не затрут друг друга. */
export async function lockPost(tx: Tx, id: string): Promise<Post | null> {
  const [post] = await tx.select().from(posts).where(eq(posts.id, id)).for("update").limit(1);
  return post ?? null;
}
