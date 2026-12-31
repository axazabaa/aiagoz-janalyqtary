import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, count, desc, eq, gt, isNull, lt } from "drizzle-orm";
import { getDb } from "../db/client";
import { type Reader, readerCodes, readerSessions, readers } from "../db/schema-posts";
import { limited } from "../limits";
import { sendCode, smsReady, testLoginAllowed } from "./sms";

const CODE_MINUTES = 10;
const CODES_PER_DAY = 6;
const TRIES_PER_CODE = 5;
export const SESSION_DAYS = 90;

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const codeHash = (phone: string, code: string) => sha(`${phone}:${code}`);

export type CodeResult =
  | { state: "sent" }
  /** Только без подключённого SMS-сервиса и не на рабочем сервере. */
  | { state: "test"; code: string }
  | { state: "throttled" | "blocked" | "unavailable" };

export async function requestCode(phone: string, ip: string): Promise<CodeResult> {
  const db = await getDb();
  const [reader] = await db.select().from(readers).where(eq(readers.phone, phone)).limit(1);
  if (reader?.isBlocked) return { state: "blocked" };
  if (!smsReady() && !testLoginAllowed()) return { state: "unavailable" };

  const [today] = await db
    .select({ n: count() })
    .from(readerCodes)
    .where(and(eq(readerCodes.phone, phone), gt(readerCodes.createdAt, new Date(Date.now() - 86_400_000))));
  const tooMany = smsReady() && (today?.n ?? 0) >= CODES_PER_DAY;
  if (tooMany || (await limited(`code:${ip}`, 15, 30))) return { state: "throttled" };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(readerCodes).values({
    phone,
    codeHash: codeHash(phone, code),
    expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000),
  });
  if (!smsReady()) return { state: "test", code };
  return (await sendCode(phone, code)) ? { state: "sent" } : { state: "unavailable" };
}

/** Подходит только последний код, и только пока не кончились попытки. */
export async function confirmCode(phone: string, code: string): Promise<{ token: string; reader: Reader } | null> {
  const db = await getDb();
  const [last] = await db
    .select()
    .from(readerCodes)
    .where(and(eq(readerCodes.phone, phone), isNull(readerCodes.usedAt), gt(readerCodes.expiresAt, new Date())))
    .orderBy(desc(readerCodes.id))
    .limit(1);
  if (!last || last.attempts >= TRIES_PER_CODE) return null;

  await db.update(readerCodes).set({ attempts: last.attempts + 1 }).where(eq(readerCodes.id, last.id));
  const expected = Buffer.from(last.codeHash);
  const actual = Buffer.from(codeHash(phone, code));
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  const [used] = await db
    .update(readerCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(readerCodes.id, last.id), isNull(readerCodes.usedAt)))
    .returning({ id: readerCodes.id });
  if (!used) return null;

  await db.insert(readers).values({ phone, consentAt: new Date() }).onConflictDoNothing();
  const [reader] = await db.select().from(readers).where(eq(readers.phone, phone)).limit(1);
  if (!reader || reader.isBlocked) return null;

  const token = randomBytes(32).toString("base64url");
  await db.delete(readerSessions).where(lt(readerSessions.expiresAt, new Date()));
  await db.insert(readerSessions).values({
    id: sha(token),
    readerId: reader.id,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
  });
  return { token, reader };
}

export async function readerByToken(token: string): Promise<Reader | null> {
  const db = await getDb();
  const [row] = await db
    .select({ reader: readers })
    .from(readerSessions)
    .innerJoin(readers, eq(readers.id, readerSessions.readerId))
    .where(and(eq(readerSessions.id, sha(token)), gt(readerSessions.expiresAt, new Date()), eq(readers.isBlocked, false)))
    .limit(1);
  return row?.reader ?? null;
}

export async function endSession(token: string): Promise<void> {
  const db = await getDb();
  await db.delete(readerSessions).where(eq(readerSessions.id, sha(token)));
}
