import { and, count, eq, gt, lt } from "drizzle-orm";
import { getDb } from "./db/client";
import { loginAttempts } from "./db/schema";

const KEEP_MINUTES = 60;

/** Считает обращения по ключу. true – лимит исчерпан, действие выполнять не нужно. */
export async function limited(key: string, limit: number, minutes: number): Promise<boolean> {
  const db = await getDb();
  await db.delete(loginAttempts).where(lt(loginAttempts.createdAt, new Date(Date.now() - KEEP_MINUTES * 60_000)));
  const [row] = await db
    .select({ n: count() })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.key, key), gt(loginAttempts.createdAt, new Date(Date.now() - minutes * 60_000))));
  if ((row?.n ?? 0) >= limit) return true;
  await db.insert(loginAttempts).values({ key });
  return false;
}
