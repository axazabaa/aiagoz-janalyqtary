import { randomInt } from "node:crypto";
import { and, desc, eq, inArray, lt } from "drizzle-orm";
import { localNow } from "@/lib/time";
import { type Actor, assertCan, isEditor } from "../auth/permissions";
import { getDb } from "../db/client";
import { auditLog } from "../db/schema";
import { type Order, orders, type Post, paymentEvents, postMessages, postPrices, posts, type Reader } from "../db/schema-posts";
import { isLive, lockPost, secondsLeft } from "../posts/flow";
import { getSettings } from "../settings";
import { BankError, checkHalyk, createHalykQr, halykConfig, halykTestMode, refundHalyk } from "./halyk";

const KASPI_HOURS = 24;
/** Как часто один заказ можно проверять в банке. */
const CHECK_EVERY = 3_000;

export const siteUrl = () => (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");

/** Дата и случайный хвост: до 15 цифр, номер не повторяется даже в общей тестовой среде банка. */
const newInvoice = () => localNow(new Date()).date.replace(/-/g, "").slice(2) + String(randomInt(0, 100_000_000)).padStart(8, "0");

/** Оплатить можно одобренное объявление или продлить то, что уже показывали без изменений. */
export const canPay = (post: Pick<Post, "status">) => post.status === "awaiting_payment" || post.status === "published";

export class PayError extends Error {
  constructor(readonly reason: "state" | "term" | "bank" | "method") {
    super(reason);
  }
}

export async function payMethods() {
  const settings = await getSettings();
  return { halyk: Boolean(halykConfig()), kaspi: Boolean(settings.kaspiLink), test: halykTestMode() };
}

export async function createOrder(reader: Reader, postId: string, term: string, method: "halyk" | "kaspi"): Promise<Order> {
  const db = await getDb();
  const [post] = await db.select().from(posts).where(and(eq(posts.id, postId), eq(posts.readerId, reader.id))).limit(1);
  if (!post || !canPay(post)) throw new PayError("state");
  // Цена и срок берутся только из базы, из браузера приходит лишь название срока.
  const [price] = await db.select().from(postPrices).where(eq(postPrices.term, term)).limit(1);
  if (!price || price.amount <= 0) throw new PayError("term");

  const settings = await getSettings();
  if (method === "halyk" ? !halykConfig() : !settings.kaspiLink) throw new PayError("method");

  // Открытый счёт на тот же срок используем повторно, чтобы не плодить лишние QR.
  const open = await db
    .select()
    .from(orders)
    .where(and(eq(orders.postId, post.id), eq(orders.status, "waiting")))
    .orderBy(desc(orders.createdAt));
  const same = open.find(
    (order) => order.term === term && order.method === method && order.amount === price.amount && order.expiresAt.getTime() - Date.now() > 5 * 60_000,
  );
  if (same) return same;

  const invoice = newInvoice();
  let qr: string;
  let links: Order["links"];
  let expiresAt: Date;
  if (method === "halyk") {
    try {
      const made = await createHalykQr({ invoice, amount: price.amount }, `Аягөз жаңалықтары, жазба № ${post.number}`, `${siteUrl()}/api/pay/halyk`);
      ({ qr, links, expiresAt } = made);
    } catch (error) {
      console.error("Halyk:", error instanceof BankError ? error.message : error);
      throw new PayError("bank");
    }
  } else {
    qr = settings.kaspiLink ?? "";
    links = [{ name: "Kaspi", url: qr }];
    expiresAt = new Date(Date.now() + KASPI_HOURS * 3_600_000);
  }

  const [order] = await db
    .insert(orders)
    .values({
      invoice,
      postId: post.id,
      readerId: reader.id,
      term,
      hours: price.hours,
      amount: price.amount,
      method,
      isTest: method === "halyk" && halykTestMode(),
      qr,
      links,
      expiresAt,
    })
    .returning();
  if (!order) throw new Error("Заказ не создан");
  return order;
}

/**
 * Единственное место, где заказ становится оплаченным. Повторный вызов ничего не меняет.
 * Деньги, объявление и журнал меняются вместе или не меняются совсем.
 */
export async function settle(
  orderId: string,
  proof: { kind: "bank" | "editor" | "test"; operationId?: string; actorId?: string; payload: Record<string, unknown> },
): Promise<Order | null> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update").limit(1);
    if (!order) return null;
    if (order.status === "paid" || order.status === "refund_due" || order.status === "refunded") return order;
    if (proof.kind === "test" && !order.isTest) return order;

    const post = await lockPost(tx, order.postId);
    const now = new Date();
    await tx.insert(paymentEvents).values({ orderId, kind: `paid:${proof.kind}`, payload: proof.payload });

    // Автор поправил текст, пока шёл платёж: время начисляем, оно включится после проверки.
    const onCheck = post && (post.status === "needs_author" || post.status === "in_review");
    // За снятое или отклонённое объявление время не начисляем, деньги нужно вернуть.
    const usable = post && (canPay(post) || onCheck);
    if (post && onCheck) {
      await tx.update(posts).set({ leftSeconds: post.leftSeconds + order.hours * 3600 }).where(eq(posts.id, post.id));
      await tx.insert(postMessages).values({
        postId: post.id,
        sender: "moderator",
        textKk: "Төлем қабылданды. Жазба тексеруден өткен соң шығады.",
        textRu: "Оплата принята. Объявление выйдет после проверки.",
      });
    } else if (post && usable) {
      const start = isLive(post, now) ? now.getTime() + secondsLeft(post, now) * 1000 : now.getTime();
      await tx
        .update(posts)
        .set({
          status: "published",
          publishedAt: isLive(post, now) ? post.publishedAt : now,
          expiresAt: new Date(start + order.hours * 3_600_000),
          updatedAt: now,
        })
        .where(eq(posts.id, post.id));
      await tx.insert(postMessages).values({
        postId: post.id,
        sender: "moderator",
        textKk: "Төлем өтті, жазбаңыз сайтта тұр.",
        textRu: "Оплата прошла, объявление на сайте.",
      });
    }
    const [updated] = await tx
      .update(orders)
      .set({
        status: usable ? "paid" : "refund_due",
        paidAt: now,
        bankOperationId: proof.operationId ?? null,
        confirmedBy: proof.actorId ?? null,
      })
      .where(eq(orders.id, orderId))
      .returning();
    return updated ?? null;
  });
}

const OPEN = ["waiting"] as const;

/** Спрашивает банк об одном заказе, не чаще раза в три секунды. */
export async function refreshOrder(order: Order): Promise<Order> {
  if (order.method !== "halyk" || order.status !== "waiting") return order;
  const db = await getDb();
  const [claimed] = await db
    .update(orders)
    .set({ checkedAt: new Date() })
    .where(
      and(
        eq(orders.id, order.id),
        eq(orders.status, "waiting"),
        order.checkedAt ? lt(orders.checkedAt, new Date(Date.now() - CHECK_EVERY)) : undefined,
      ),
    )
    .returning();
  if (!claimed) return order;

  try {
    const answer = await checkHalyk(order);
    if (answer.state === "paid") {
      return (await settle(order.id, { kind: "bank", operationId: answer.operationId, payload: answer.raw })) ?? order;
    }
    // Срок QR вышел и банк подтвердил, что денег нет. Минута запаса – на платёж в последний момент.
    if (order.expiresAt.getTime() + 60_000 < Date.now()) {
      const [expired] = await db
        .update(orders)
        .set({ status: "expired" })
        .where(and(eq(orders.id, order.id), eq(orders.status, "waiting")))
        .returning();
      return expired ?? order;
    }
  } catch (error) {
    console.error("Проверка оплаты:", error instanceof BankError ? error.message : error);
  }
  return claimed;
}

export async function getMyOrder(reader: Reader, id: string): Promise<Order | null> {
  const db = await getDb();
  const [order] = await db.select().from(orders).where(and(eq(orders.id, id), eq(orders.readerId, reader.id))).limit(1);
  return order ?? null;
}

/** Уведомление банка: только повод спросить его самому. */
export async function onBankNotice(invoice: string, payload: Record<string, unknown>): Promise<void> {
  const db = await getDb();
  const [order] = await db.select().from(orders).where(eq(orders.invoice, invoice)).limit(1);
  if (!order) return;
  await db.insert(paymentEvents).values({ orderId: order.id, kind: "notice", payload });
  await refreshOrder(order);
}

/** Раз в минуту добирает платежи, о которых банк не сообщил. Запускается из instrumentation.ts. */
export async function reconcileOrders(): Promise<void> {
  const db = await getDb();
  const open = await db.select().from(orders).where(and(inArray(orders.status, [...OPEN]), eq(orders.method, "halyk"))).limit(50);
  for (const order of open) await refreshOrder(order);
  await db
    .update(orders)
    .set({ status: "expired" })
    .where(and(eq(orders.status, "waiting"), eq(orders.method, "kaspi"), lt(orders.expiresAt, new Date())));
}

/** «Я оплатил» по ссылке Kaspi: заказ попадает к редактору на проверку. */
export async function claimPaid(reader: Reader, id: string): Promise<void> {
  const db = await getDb();
  await db
    .update(orders)
    .set({ status: "claimed" })
    .where(and(eq(orders.id, id), eq(orders.readerId, reader.id), eq(orders.method, "kaspi"), eq(orders.status, "waiting")));
}

export async function payInTestMode(reader: Reader, id: string): Promise<void> {
  const order = await getMyOrder(reader, id);
  if (order?.isTest && halykTestMode()) await settle(order.id, { kind: "test", payload: { test: true } });
}

/* ---------- Редакция ---------- */

export async function listOrders(actor: Actor) {
  assertCan(isEditor(actor));
  const db = await getDb();
  return db
    .select({ order: orders, number: posts.number, title: posts.title, status: posts.status })
    .from(orders)
    .innerJoin(posts, eq(posts.id, orders.postId))
    .orderBy(desc(orders.createdAt))
    .limit(300);
}

export async function confirmOrder(actor: Actor, id: string): Promise<void> {
  assertCan(isEditor(actor));
  const db = await getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  // Оплату через банк подтверждает только банк, руками – лишь платежи по ссылке Kaspi.
  assertCan(order?.method === "kaspi" && (order.status === "claimed" || order.status === "waiting" || order.status === "expired"));
  await settle(id, { kind: "editor", actorId: actor.id, payload: { by: actor.id } });
  await db.insert(auditLog).values({ userId: actor.id, action: "confirm", entity: "order", entityId: id });
}

export async function declineOrder(actor: Actor, id: string): Promise<void> {
  assertCan(isEditor(actor));
  const db = await getDb();
  await db.update(orders).set({ status: "cancelled" }).where(and(eq(orders.id, id), eq(orders.status, "claimed")));
  await db.insert(auditLog).values({ userId: actor.id, action: "decline", entity: "order", entityId: id });
}

/** Возврат: через банк, если платёж банковский, иначе редактор отмечает, что вернул деньги сам. */
export async function refundOrder(actor: Actor, id: string): Promise<"done" | "bank_error"> {
  assertCan(isEditor(actor));
  const db = await getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  assertCan(order?.status === "paid" || order?.status === "refund_due");
  if (!order) return "bank_error";
  if (order.method === "halyk" && !order.isTest) {
    try {
      await refundHalyk(order);
    } catch (error) {
      console.error("Возврат:", error instanceof BankError ? error.message : error);
      return "bank_error";
    }
  }
  await db.transaction(async (tx) => {
    await tx.update(orders).set({ status: "refunded" }).where(eq(orders.id, id));
    await tx.insert(paymentEvents).values({ orderId: id, kind: "refunded", payload: { by: actor.id } });
    await tx.insert(auditLog).values({ userId: actor.id, action: "refund", entity: "order", entityId: id, meta: { amount: order.amount } });
  });
  return "done";
}
