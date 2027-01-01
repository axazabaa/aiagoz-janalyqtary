import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { type Post, posts } from "../db/schema-posts";

export * from "@/lib/post-flow";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Строку объявления блокируем до конца операции: два платежа разом не затрут друг друга. */
export async function lockPost(tx: Tx, id: string): Promise<Post | null> {
  const [post] = await tx.select().from(posts).where(eq(posts.id, id)).for("update").limit(1);
  return post ?? null;
}
