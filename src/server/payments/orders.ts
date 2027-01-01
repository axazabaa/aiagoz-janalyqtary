import { randomInt } from "node:crypto";
import { and, asc, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { localNow } from "@/lib/time";
import { type Actor, assertCan, isEditor } from "../auth/permissions";
import { getDb } from "../db/client";
import { auditLog } from "../db/schema";
import { type Order, orders, type Post, paymentEvents, postMessages, postPrices, posts, type Reader } from "../db/schema-posts";
import { isFree, isLive, lockPost, secondsLeft, type Tx } from "../posts/flow";
import { getSettings } from "../settings";
import { siteUrl } from "../site";
import { BankError, checkHalyk, createHalykQr, halykConfig, halykTestMode, refundHalyk } from "./halyk";

const KASPI_HOURS = 24;
/** Как часто один заказ можно проверять в банке. */
const CHECK_EVERY = 3_000;

/** Дата и случайный хвост: до 15 цифр, номер не повторяется даже в общей тестовой среде банка. */
const newInvoice = () => localNow(new Date()).date.replace(/-/g, "").slice(2) + String(randomInt(0, 100_000_000)).padStart(8, "0");

/** Оплатить можно одобренное объявление или продлить то, что уже показывали без изменений. В бесплатном разделе платить не за что. */
export const canPay = (post: Pick<Post, "status" | "rubric">) => (post.status === "awaiting_payment" || post.status === "published") && !isFree(post.rubric);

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

const say = (tx: Tx, postId: string, kk: string, ru: string) => tx.insert(postMessages).values({ postId, sender: "moderator", textKk: kk, textRu: ru });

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
      await say(tx, post.id, "Төлем қабылданды. Жазба тексеруден өткен соң шығады.", "Оплата принята. Объявление выйдет после проверки.");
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
      await say(tx, post.id, "Төлем өтті, жазбаңыз сайтта тұр.", "Оплата прошла, объявление на сайте.");
    }
    const [updated] = await tx
      .update(orders)
      .set({
        status: usable ? "paid" : "refund_due",
        paidAt: now,
        bankOperationId: proof.operationId ?? order.bankOperationId,
        confirmedBy: proof.actorId ?? null,
        note: null,
      })
      .where(eq(orders.id, orderId))
      .returning();
    return updated ?? null;
  });
}

/** Банк видит деньги, но что-то не сходится: показываем редактору, сами ничего не решаем. */
async function askEditor(order: Order, note: string, operationId: string | undefined, payload: Record<string, unknown>): Promise<Order> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [changed] = await tx
      .update(orders)
      .set({ status: "claimed", note, bankOperationId: operationId ?? null })
      .where(and(eq(orders.id, order.id), inArray(orders.status, ["waiting", "expired"])))
      .returning();
    if (changed) await tx.insert(paymentEvents).values({ orderId: order.id, kind: "unclear", payload });
    return changed ?? order;
  });
}

/**
 * Спрашивает банк об одном заказе, не чаще раза в три секунды.
 * late – банк сам прислал уведомление: проверяем и тот счёт, срок которого уже вышел.
 */
export async function refreshOrder(order: Order, late = false): Promise<Order> {
  // Счёт под вопросом у редактора тоже перепроверяем: блокировка в банке может стать списанием.
  const open: Order["status"][] = late ? ["waiting", "claimed", "expired"] : ["waiting", "claimed"];
  if (order.method !== "halyk" || !open.includes(order.status)) return order;
  const db = await getDb();
  const [claimed] = await db
    .update(orders)
    .set({ checkedAt: new Date() })
    .where(
      and(
        eq(orders.id, order.id),
        inArray(orders.status, open),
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
    if (answer.state === "unclear") return claimed.status === "claimed" ? claimed : await askEditor(claimed, answer.note ?? "", answer.operationId, answer.raw);
    // Срок QR вышел и банк подтвердил, что денег нет. Минута запаса – на платёж в последний момент.
    if (claimed.status === "waiting" && order.expiresAt.getTime() + 60_000 < Date.now()) {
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
  await refreshOrder(order, true);
}

/** Раз в минуту добирает платежи, о которых банк не сообщил. Запускается из instrumentation.ts. */
export async function reconcileOrders(): Promise<void> {
  const db = await getDb();
  const open = await db
    .select()
    .from(orders)
    .where(and(inArray(orders.status, ["waiting", "claimed"]), eq(orders.method, "halyk")))
    // Сначала те, что дольше всех не проверялись: при сбое банка очередь не застрянет на одних и тех же.
    .orderBy(sql`${orders.checkedAt} asc nulls first`)
    .limit(50);
  for (const order of open) await refreshOrder(order);
  await db
    .update(orders)
    .set({ status: "expired" })
    .where(and(eq(orders.status, "waiting"), eq(orders.method, "kaspi"), lt(orders.expiresAt, new Date())));
}

/** «Я оплатил» по ссылке Kaspi: заказ попадает к редактору на проверку. Опоздавшие тоже могут сообщить. */
export async function claimPaid(reader: Reader, id: string): Promise<void> {
  const db = await getDb();
  await db
    .update(orders)
    .set({ status: "claimed" })
    .where(and(eq(orders.id, id), eq(orders.readerId, reader.id), eq(orders.method, "kaspi"), inArray(orders.status, ["waiting", "expired"])));
}

export async function payInTestMode(reader: Reader, id: string): Promise<void> {
  const order = await getMyOrder(reader, id);
  if (order?.isTest && halykTestMode()) await settle(order.id, { kind: "test", payload: { test: true } });
}

/* ---------- Редакция ---------- */

export const ORDERS_PAGE = 50;

export async function listOrders(actor: Actor, page = 1) {
  assertCan(isEditor(actor));
  const db = await getDb();
  return db
    .select({ order: orders, number: posts.number, title: posts.title, status: posts.status })
    .from(orders)
    .innerJoin(posts, eq(posts.id, orders.postId))
    // Сверху то, что ждёт редактора, дальше по дате.
    .orderBy(asc(sql`case when ${orders.status} in ('claimed', 'refund_due') then 0 else 1 end`), desc(orders.createdAt))
    .limit(ORDERS_PAGE + 1)
    .offset((page - 1) * ORDERS_PAGE);
}

/** Выручка: только настоящие оплаченные счета, сумму считает база. Месяц – по времени Аягоза. */
export async function revenue(actor: Actor, now = new Date()) {
  assertCan(isEditor(actor));
  const db = await getDb();
  const month = localNow(now).date.slice(0, 7);
  const thisMonth = sql`to_char(${orders.paidAt} at time zone 'Asia/Almaty', 'YYYY-MM') = ${month}`;
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(${orders.amount}), 0)::int`,
      month: sql<number>`coalesce(sum(${orders.amount}) filter (where ${thisMonth}), 0)::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(orders)
    .where(and(eq(orders.status, "paid"), eq(orders.isTest, false)));
  return row ?? { total: 0, month: 0, count: 0 };
}

/** state – пока редактор смотрел, счёт уже изменился. */
export type OrderResult = "done" | "state" | "bank_error";

export async function confirmOrder(actor: Actor, id: string): Promise<OrderResult> {
  assertCan(isEditor(actor));
  const db = await getDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  // Оплату через банк подтверждает банк. Руками – платежи по ссылке Kaspi и те, где банк ответил неясно.
  const byHand = order?.method === "kaspi" ? ["claimed", "waiting", "expired"].includes(order.status) : order?.status === "claimed" && Boolean(order.note);
  if (!byHand) return "state";
  await settle(id, { kind: "editor", actorId: actor.id, payload: { by: actor.id } });
  await db.insert(auditLog).values({ userId: actor.id, action: "confirm", entity: "order", entityId: id });
  return "done";
}

export async function declineOrder(actor: Actor, id: string): Promise<OrderResult> {
  assertCan(isEditor(actor));
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [order] = await tx.update(orders).set({ status: "cancelled" }).where(and(eq(orders.id, id), eq(orders.status, "claimed"))).returning();
    if (!order) return "state";
    await say(tx, order.postId, "Редактор төлеміңізді таппады. Төлеген болсаңыз, чекті редакцияға жіберіңіз.", "Редактор не нашёл ваш платёж. Если вы платили, пришлите чек в редакцию.");
    await tx.insert(auditLog).values({ userId: actor.id, action: "decline", entity: "order", entityId: id });
    return "done";
  });
}

/**
 * Возврат: через банк, если платёж банковский, иначе редактор отмечает, что вернул деньги сам.
 * Строка счёта заблокирована до конца: второе нажатие не вернёт деньги дважды.
 * Вместе с деньгами уходит и оплаченное ими время.
 */
export async function refundOrder(actor: Actor, id: string): Promise<OrderResult> {
  assertCan(isEditor(actor));
  const db = await getDb();
  return db.transaction(async (tx): Promise<OrderResult> => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for("update").limit(1);
    if (!order || (order.status !== "paid" && order.status !== "refund_due")) return "state";
    if (order.method === "halyk" && !order.isTest) {
      try {
        await refundHalyk(order);
      } catch (error) {
        console.error("Возврат:", error instanceof BankError ? error.message : error);
        return "bank_error";
      }
    }

    const post = order.status === "paid" ? await lockPost(tx, order.postId) : null;
    if (post) {
      const now = new Date();
      const left = (isLive(post, now) ? secondsLeft(post, now) : post.leftSeconds) - order.hours * 3600;
      if (isLive(post, now)) {
        await tx
          .update(posts)
          .set(left > 0 ? { expiresAt: new Date(now.getTime() + left * 1000), updatedAt: now } : { status: "awaiting_payment", expiresAt: null, leftSeconds: 0, updatedAt: now })
          .where(eq(posts.id, post.id));
      } else if (post.leftSeconds > 0) {
        await tx.update(posts).set({ leftSeconds: Math.max(0, left) }).where(eq(posts.id, post.id));
      }
    }
    await tx.update(orders).set({ status: "refunded" }).where(eq(orders.id, id));
    if (order.status === "paid") await say(tx, order.postId, "Ақшаңыз қайтарылды. Осы төлемнің мерзімі алынды.", "Деньги возвращены, оплаченный ими срок снят.");
    else await say(tx, order.postId, "Ақшаңыз қайтарылды.", "Деньги возвращены.");
    await tx.insert(paymentEvents).values({ orderId: id, kind: "refunded", payload: { by: actor.id } });
    await tx.insert(auditLog).values({ userId: actor.id, action: "refund", entity: "order", entityId: id, meta: { amount: order.amount } });
    return "done";
  });
}

/** Есть ли деньги читателя, с которыми редакция ещё не разобралась: пока они есть, удалять его данные рано. */
export async function hasMoneyInPlay(readerId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.readerId, readerId), inArray(orders.status, ["claimed", "refund_due"])))
    .limit(1);
  return Boolean(row);
}
