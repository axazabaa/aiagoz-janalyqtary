import { count, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { type Actor, assertCan, isEditor } from "./auth/permissions";
import { getDb } from "./db/client";
import { auditLog } from "./db/schema";
import { letters } from "./db/schema-posts";
import { removeMedia } from "./media";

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

export const LETTERS_PAGE = 30;

/** Сверху те, на которые ещё не ответили, внутри каждой группы – свежие. */
export async function listLetters(actor: Actor, page = 1) {
  assertCan(isEditor(actor));
  const db = await getDb();
  return db
    .select()
    .from(letters)
    .orderBy(sql`${letters.doneAt} is not null`, desc(letters.createdAt))
    .limit(LETTERS_PAGE + 1)
    .offset((page - 1) * LETTERS_PAGE);
}

export async function setLetterDone(actor: Actor, id: number, done: boolean): Promise<void> {
  assertCan(isEditor(actor));
  const db = await getDb();
  await db.update(letters).set({ doneAt: done ? new Date() : null }).where(eq(letters.id, id));
}

/** В письме имя и телефон человека, поэтому отработанное письмо можно стереть совсем. */
export async function deleteLetter(actor: Actor, id: number): Promise<void> {
  assertCan(isEditor(actor));
  const db = await getDb();
  const [gone] = await db.transaction(async (tx) => {
    const rows = await tx.delete(letters).where(eq(letters.id, id)).returning({ photo: letters.photo });
    if (rows.length) await tx.insert(auditLog).values({ userId: actor.id, action: "delete", entity: "letter", entityId: String(id) });
    return rows;
  });
  if (gone?.photo) await removeMedia([gone.photo]);
}

export async function countOpenLetters(): Promise<number> {
  const db = await getDb();
  const [row] = await db.select({ n: count() }).from(letters).where(isNull(letters.doneAt));
  return row?.n ?? 0;
}
