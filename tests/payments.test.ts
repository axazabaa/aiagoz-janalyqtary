import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as t from "@/server/db/tables";
import * as orders from "@/server/payments/orders";
import * as posts from "@/server/posts/posts";
import { bank, hoursLeft, newReader, paidPost, prepare, type Reader, reload, reloadOrder, stubNetwork, submit, talk, useBank, type User } from "./helpers";

useBank();
let db: Awaited<ReturnType<typeof prepare>>["db"];
let close: () => Promise<void>;
let reader: Reader;
let stranger: Reader;
let editor: User;

beforeAll(async () => {
  const world = await prepare();
  ({ db, stranger, editor } = world);
  close = world.handle.close;
}, 60_000);
beforeEach(async () => {
  stubNetwork();
  reader = await newReader();
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await close();
});

const bill = async (method: "halyk" | "kaspi" = "halyk") => {
  const post = await submit(reader);
  return { post, order: await orders.createOrder(reader, post.id, "d3", method) };
};
const answer = (status: typeof bank.status, order: { amount: number; invoice: string }, amount = order.amount) => Object.assign(bank, { status, amount, invoice: order.invoice });

describe("оплата по QR", () => {
  it("деньги включают объявление ровно на оплаченный срок, повторное уведомление ничего не добавляет", async () => {
    const { post, order } = await bill();
    answer("paid", order);
    expect((await orders.refreshOrder({ ...order, checkedAt: null })).status).toBe("paid");
    const live = await reload(post.id);
    expect(live.status).toBe("published");
    expect(hoursLeft(live)).toBe(72);

    await orders.onBankNotice(order.invoice, { code: "ok" });
    await orders.onBankNotice(order.invoice, { code: "ok" });
    await orders.settle(order.id, { kind: "bank", operationId: "again", payload: {} });
    expect((await reload(post.id)).expiresAt!.getTime()).toBe(live.expiresAt!.getTime());
  });

  it("чужому уведомлению без подтверждения банка не верит", async () => {
    const { post, order } = await bill();
    await orders.onBankNotice(order.invoice, { code: "ok", amount: order.amount });
    expect((await reload(post.id)).status).toBe("awaiting_payment");
  });

  it("не та сумма: объявление не выходит, счёт показываем редактору", async () => {
    const { post, order } = await bill();
    answer("paid", order, order.amount - 100);
    const asked = await orders.refreshOrder({ ...order, checkedAt: null });
    expect(asked.status).toBe("claimed");
    expect(asked.note).toContain("1100");
    expect((await reload(post.id)).status).toBe("awaiting_payment");
    expect(await orders.confirmOrder(editor, order.id)).toBe("done");
    expect((await reload(post.id)).status).toBe("published");
    expect(await reloadOrder(order.id)).toMatchObject({ status: "paid", note: null, bankOperationId: `op-${order.invoice}` });
  });

  it("заблокированные деньги не теряются: когда банк их спишет, объявление выйдет само", async () => {
    const { post, order } = await bill();
    answer("AUTH", order);
    await orders.refreshOrder({ ...order, checkedAt: null });
    expect((await reloadOrder(order.id)).status).toBe("claimed");
    answer("paid", order);
    await orders.refreshOrder({ ...(await reloadOrder(order.id)), checkedAt: null });
    expect((await reload(post.id)).status).toBe("published");
  });

  it("платёж, о котором банк сообщил после срока QR, тоже засчитывается", async () => {
    const { post, order } = await bill();
    await db.update(t.orders).set({ expiresAt: new Date(Date.now() - 120_000) }).where(eq(t.orders.id, order.id));
    await orders.reconcileOrders();
    expect((await reloadOrder(order.id)).status).toBe("expired");
    await db.update(t.orders).set({ checkedAt: null }).where(eq(t.orders.id, order.id));
    answer("paid", order);
    await orders.onBankNotice(order.invoice, { code: "ok" });
    expect((await reloadOrder(order.id)).status).toBe("paid");
    expect((await reload(post.id)).status).toBe("published");
  });

  it("оплата снятого объявления помечается на возврат", async () => {
    const { post, order } = await bill();
    await posts.removeMine(reader, post.number);
    answer("paid", order);
    expect((await orders.refreshOrder({ ...order, checkedAt: null })).status).toBe("refund_due");
    expect((await reload(post.id)).status).toBe("removed");
  });

  it("цену берёт с сервера, чужое объявление оплатить не даёт", async () => {
    const { post, order } = await bill();
    expect(order.amount).toBe(1200);
    await expect(orders.createOrder(stranger, post.id, "d3", "halyk")).rejects.toThrow("state");
    await expect(orders.createOrder(reader, post.id, "vechno", "halyk")).rejects.toThrow("term");
    expect((await orders.createOrder(reader, post.id, "d3", "halyk")).id).toBe(order.id);
  });

  it("правка во время оплаты не сжигает срок", async () => {
    const { post, order } = await bill();
    await posts.decide(editor, post.number, "ask", "Суретін қосыңыз");
    answer("paid", order);
    await orders.refreshOrder({ ...order, checkedAt: null });
    expect(await reload(post.id)).toMatchObject({ status: "needs_author", leftSeconds: 72 * 3600 });
    await posts.decide(editor, post.number, "approve", "");
    expect(hoursLeft(await reload(post.id))).toBe(72);
  });
});

describe("ссылка Kaspi", () => {
  it("читатель сообщает, редактор подтверждает, объявление выходит", async () => {
    const { post, order } = await bill("kaspi");
    await orders.claimPaid(stranger, order.id);
    expect((await reloadOrder(order.id)).status).toBe("waiting");
    await orders.claimPaid(reader, order.id);
    expect((await orders.listOrders(editor))[0]?.order.id).toBe(order.id);
    expect(await orders.confirmOrder(editor, order.id)).toBe("done");
    expect((await reload(post.id)).status).toBe("published");
    expect(await orders.confirmOrder(editor, order.id)).toBe("state");
  });
  it("опоздавший на сутки ещё может сказать, что заплатил", async () => {
    const { order } = await bill("kaspi");
    await db.update(t.orders).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(t.orders.id, order.id));
    await orders.reconcileOrders();
    expect((await reloadOrder(order.id)).status).toBe("expired");
    await orders.claimPaid(reader, order.id);
    expect((await reloadOrder(order.id)).status).toBe("claimed");
  });
  it("если платёж не нашли, читатель узнаёт об этом", async () => {
    const { post, order } = await bill("kaspi");
    await orders.claimPaid(reader, order.id);
    expect(await orders.declineOrder(editor, order.id)).toBe("done");
    expect((await talk(post.id)).at(-1)?.textRu).toContain("не нашёл ваш платёж");
    expect(await orders.declineOrder(editor, order.id)).toBe("state");
  });
  it("банковский счёт руками не подтвердить", async () => {
    const { order } = await bill();
    expect(await orders.confirmOrder(editor, order.id)).toBe("state");
    expect((await reloadOrder(order.id)).status).toBe("waiting");
  });
});

describe("возврат", () => {
  const real = (id: string) => db.update(t.orders).set({ isTest: false }).where(eq(t.orders.id, id));

  it("вместе с деньгами уходит оплаченный срок, автор получает сообщение", async () => {
    const { post, order } = await paidPost(reader);
    await real(order.id);
    expect(await orders.refundOrder(editor, order.id)).toBe("done");
    expect(await reload(post.id)).toMatchObject({ status: "awaiting_payment", expiresAt: null });
    expect((await talk(post.id)).at(-1)?.textRu).toContain("Деньги возвращены");
  });
  it("если оплачено дважды, возврат одного платежа оставляет срок другого", async () => {
    const { post, order } = await paidPost(reader);
    const second = await orders.createOrder(reader, post.id, "d5", "halyk");
    await orders.settle(second.id, { kind: "bank", operationId: "op-second", payload: {} });
    expect(hoursLeft(await reload(post.id))).toBe(192);
    await real(order.id);
    await orders.refundOrder(editor, order.id);
    expect(await reload(post.id)).toMatchObject({ status: "published" });
    expect(hoursLeft(await reload(post.id))).toBe(120);
  });
  it("два нажатия подряд возвращают деньги один раз", async () => {
    const { order } = await paidPost(reader);
    await real(order.id);
    const results = await Promise.all([orders.refundOrder(editor, order.id), orders.refundOrder(editor, order.id)]);
    expect(results.sort()).toEqual(["done", "state"]);
    expect(bank.refunds).toBe(1);
  });
  it("банк отказал: ничего не меняем", async () => {
    const { post, order } = await paidPost(reader);
    await real(order.id);
    bank.refuse = true;
    expect(await orders.refundOrder(editor, order.id)).toBe("bank_error");
    expect((await reloadOrder(order.id)).status).toBe("paid");
    expect((await reload(post.id)).status).toBe("published");
  });
});

describe("выручка", () => {
  it("считает только настоящие оплаченные счета", async () => {
    const before = await orders.revenue(editor);
    const { order } = await paidPost(reader);
    expect(await orders.revenue(editor)).toEqual(before);
    await db.update(t.orders).set({ isTest: false }).where(eq(t.orders.id, order.id));
    const after = await orders.revenue(editor);
    expect(after).toEqual({ total: before.total + 1200, month: before.month + 1200, count: before.count + 1 });
  });
});
