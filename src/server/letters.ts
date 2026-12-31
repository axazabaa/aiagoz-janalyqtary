import { asc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { type Actor, assertCan, isEditor } from "./auth/permissions";
import { getDb } from "./db/client";
import { articleViews, letters } from "./db/schema-posts";

export const letterInput = z.object({
  kind: z.enum(["news", "question", "ad"]),
  name: z.string().trim().min(2).max(80),
  contact: z.string().trim().min(5).max(120),
  text: z.string().trim().min(10).max(4000),
});

export async function saveLetter(input: z.output<typeof letterInput>, photo: string | null): Promise<void> {
  const db = await getDb();
  await db.insert(letters).values({ ...input, photo });
}

export async function listLetters(actor: Actor) {
  assertCan(isEditor(actor));
  const db = await getDb();
  return db.select().from(letters).orderBy(sql`${letters.doneAt} is not null`, asc(letters.doneAt), sql`${letters.createdAt} desc`).limit(200);
}

export async function setLetterDone(actor: Actor, id: number, done: boolean): Promise<void> {
  assertCan(isEditor(actor));
  const db = await getDb();
  await db.update(letters).set({ doneAt: done ? new Date() : null }).where(eq(letters.id, id));
}

export async function countOpenLetters(): Promise<number> {
  const db = await getDb();
  const rows = await db.select({ id: letters.id }).from(letters).where(isNull(letters.doneAt));
  return rows.length;
}

export async function countArticleView(slug: string): Promise<void> {
  const db = await getDb();
  await db
    .insert(articleViews)
    .values({ slug, count: 1 })
    .onConflictDoUpdate({ target: articleViews.slug, set: { count: sql`${articleViews.count} + 1` } });
}
