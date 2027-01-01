import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, count, desc, eq, gt, inArray, isNull, lt, sql } from "drizzle-orm";
import { getDb } from "../db/client";
import { auditLog } from "../db/schema";
import { orders, postChecks, postMessages, postPhotos, postReports, posts, type Reader, readerCodes, readerSessions, readers, uploads } from "../db/schema-posts";
import { limited } from "../limits";
import { forgetResized, removeMedia } from "../media";
import { sendCode, smsReady, testLoginAllowed } from "./sms";

const CODE_MINUTES = 10;
const CODES_PER_DAY = 6;
const TRIES_PER_CODE = 5;
/** Раньше этого времени второй код на тот же номер не отправляем. */
const WAIT_SECONDS = 60;
/** Потолок на весь сайт: каждая SMS стоит газете денег, за границу дороже. */
const SMS_PER_HOUR = { local: 200, abroad: 40 };
export const SESSION_DAYS = 90;

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const codeHash = (phone: string, code: string) => sha(`${phone}:${code}`);

export type CodeResult =
  | { state: "sent" }
  /** Только без подключённого SMS-сервиса и не на рабочем сервере. */
  | { state: "test"; code: string }
  | { state: "wait" | "throttled" | "blocked" | "unavailable" };

export async function requestCode(phone: string, ip: string): Promise<CodeResult> {
  const db = await getDb();
  const [reader] = await db.select().from(readers).where(eq(readers.phone, phone)).limit(1);
  if (reader?.isBlocked) return { state: "blocked" };
  if (!smsReady() && !testLoginAllowed()) return { state: "unavailable" };

  if (smsReady()) {
    const recent = await db
      .select({ createdAt: readerCodes.createdAt })
      .from(readerCodes)
      .where(and(eq(readerCodes.phone, phone), gt(readerCodes.createdAt, new Date(Date.now() - 86_400_000))))
      .orderBy(desc(readerCodes.id));
    if (recent[0] && Date.now() - recent[0].createdAt.getTime() < WAIT_SECONDS * 1000) return { state: "wait" };
    if (recent.length >= CODES_PER_DAY) return { state: "throttled" };
  }
  if (await limited(`code:${ip}`, 15, 30)) return { state: "throttled" };
  if (smsReady()) {
    const zone = phone.startsWith("+77") ? "local" : "abroad";
    if (await limited(`sms:${zone}`, SMS_PER_HOUR[zone], 60)) return { state: "unavailable" };
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const [created] = await db
    .insert(readerCodes)
    .values({ phone, codeHash: codeHash(phone, code), expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000) })
    .returning({ id: readerCodes.id });
  if (!smsReady()) return { state: "test", code };
  if (await sendCode(phone, code)) return { state: "sent" };
  // Не ушло – не считаем: человек сможет сразу попробовать ещё раз.
  if (created) await db.delete(readerCodes).where(eq(readerCodes.id, created.id));
  return { state: "unavailable" };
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
  if (!last) return null;

  // Попытку списывает сама база, до сравнения: сотня одновременных запросов не даст сотню попыток.
  const [tried] = await db
    .update(readerCodes)
    .set({ attempts: sql`${readerCodes.attempts} + 1` })
    .where(and(eq(readerCodes.id, last.id), isNull(readerCodes.usedAt), lt(readerCodes.attempts, TRIES_PER_CODE)))
    .returning({ id: readerCodes.id });
  if (!tried) return null;

  const expected = Buffer.from(last.codeHash);
  const actual = Buffer.from(codeHash(phone, code));
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  const [used] = await db
    .update(readerCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(readerCodes.id, last.id), isNull(readerCodes.usedAt)))
    .returning({ id: readerCodes.id });
  if (!used) return null;

  // Согласие человек подтверждает при каждом входе, храним последнее.
  await db.insert(readers).values({ phone, consentAt: new Date() }).onConflictDoUpdate({ target: readers.phone, set: { consentAt: new Date() } });
  const [reader] = await db.select().from(readers).where(eq(readers.phone, phone)).limit(1);
  if (!reader || reader.isBlocked) return null;

  const token = randomBytes(32).toString("base64url");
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

/**
 * Удаляет личные данные читателя, как обещано в правилах: телефон, имя, объявления,
 * переписку и загруженные файлы. Оплаченные счета остаются для бухгалтерии,
 * но по ним уже не узнать человека.
 */
export async function forgetReader(readerId: string, actorId: string | null = null): Promise<void> {
  const db = await getDb();
  const files = await db.transaction(async (tx) => {
    const [reader] = await tx.select().from(readers).where(eq(readers.id, readerId)).for("update").limit(1);
    if (!reader) return [];
    const mine = await tx.select({ id: posts.id, video: posts.video }).from(posts).where(eq(posts.readerId, readerId));
    const ids = mine.map((post) => post.id);
    const photos = ids.length ? await tx.select({ path: postPhotos.path }).from(postPhotos).where(inArray(postPhotos.postId, ids)) : [];
    const loaded = await tx.select({ path: uploads.path }).from(uploads).where(eq(uploads.readerId, readerId));
    const billed = new Set((await tx.select({ postId: orders.postId }).from(orders).where(eq(orders.readerId, readerId))).map((order) => order.postId));

    const free = ids.filter((id) => !billed.has(id));
    const kept = ids.filter((id) => billed.has(id));
    if (free.length) await tx.delete(posts).where(inArray(posts.id, free));
    if (kept.length) {
      for (const table of [postPhotos, postMessages, postChecks, postReports]) await tx.delete(table).where(inArray(table.postId, kept));
      await tx
        .update(posts)
        .set({ title: "Өшірілген жазба", text: "", place: null, contactName: "–", contactPhone: null, sourceUrl: null, video: null, status: "removed", removedBy: "reader", rejectReason: null, expiresAt: null, leftSeconds: 0, askedAt: null, updatedAt: new Date() })
        .where(inArray(posts.id, kept));
    }

    await tx.delete(readerCodes).where(eq(readerCodes.phone, reader.phone));
    await tx.delete(readerSessions).where(eq(readerSessions.readerId, readerId));
    await tx.delete(uploads).where(eq(uploads.readerId, readerId));
    if (kept.length) await tx.update(readers).set({ phone: `deleted:${readerId}`, name: null }).where(eq(readers.id, readerId));
    else await tx.delete(readers).where(eq(readers.id, readerId));
    await tx.insert(auditLog).values({ userId: actorId, action: "forget", entity: "reader", entityId: readerId, meta: { posts: ids.length, by: actorId ? "editor" : "reader" } });
    return [...photos.map((photo) => photo.path), ...loaded.map((file) => file.path), ...mine.flatMap((post) => post.video ?? [])];
  });
  await removeMedia(files);
  if (files.length) await forgetResized();
}

/** Коды и сессии, срок которых вышел: телефоны не храним дольше, чем нужно. */
export async function forgetOldLogins(): Promise<void> {
  const db = await getDb();
  await db.delete(readerCodes).where(lt(readerCodes.createdAt, new Date(Date.now() - 2 * 86_400_000)));
  await db.delete(readerSessions).where(lt(readerSessions.expiresAt, new Date()));
}

/** Сколько человек зарегистрировалось: для страницы со статистикой. */
export async function countReaders(): Promise<number> {
  const db = await getDb();
  const [row] = await db.select({ n: count() }).from(readers);
  return row?.n ?? 0;
}
