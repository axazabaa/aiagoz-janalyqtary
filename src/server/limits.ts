import { and, count, eq, gt, lt } from "drizzle-orm";
import { getDb } from "./db/client";
import { loginAttempts } from "./db/schema";

const KEEP_HOURS = 24;

/** Считает обращения по ключу. true – лимит исчерпан, действие выполнять не нужно. */
export async function limited(key: string, limit: number, minutes: number): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.key, key), gt(loginAttempts.createdAt, new Date(Date.now() - minutes * 60_000))));
  if ((row?.n ?? 0) >= limit) return true;
  await db.insert(loginAttempts).values({ key });
  return false;
}

/** Старые записи убирает ежечасная уборка: на каждом обращении это было бы медленно. */
export async function forgetOldAttempts(): Promise<void> {
  const db = await getDb();
  await db.delete(loginAttempts).where(lt(loginAttempts.createdAt, new Date(Date.now() - KEEP_HOURS * 3_600_000)));
}