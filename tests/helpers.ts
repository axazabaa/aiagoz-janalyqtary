import { eq } from "drizzle-orm";
import { vi } from "vitest";
import { getHandle } from "@/server/db/client";
import { PRICES } from "@/server/db/seed/posts";
import * as t from "@/server/db/tables";
import * as orders from "@/server/payments/orders";
import * as posts from "@/server/posts/posts";
import { postInput } from "@/server/posts/validation";
import * as settings from "@/server/settings";

export type Reader = typeof t.readers.$inferSelect;
export type User = typeof t.users.$inferSelect;

/** Банк и SMS в тестах отвечают заранее заданным образом: в сеть тесты не ходят. */
export const bank = { status: "waiting" as "waiting" | "paid" | "AUTH", amount: 0, invoice: "", refunds: 0, refuse: false };
export const sms = { sent: [] as string[], broken: false };

export function useBank() {
  Object.assign(process.env, { HALYK_MODE: "test", HALYK_CLIENT_ID: "test-client", HALYK_CLIENT_SECRET: "test-secret", HALYK_TERMINAL_ID: "test-terminal" });
  for (const key of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "MODERATOR_AI", "SMSC_LOGIN", "SMSC_PASSWORD"]) delete process.env[key];
}

export function stubNetwork() {
  Object.assign(bank, { status: "waiting", amount: 0, invoice: "", refunds: 0, refuse: false });
  Object.assign(sms, { sent: [], broken: false });
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const address = String(url instanceof Request ? url.url : url);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    if (address.includes("smsc.kz")) {
      if (sms.broken) return json({ error: "no money", error_code: 3 });
      sms.sent.push(String(init?.body));
      return json({ id: sms.sent.length });
    }
    if (address.includes("/oauth2/token")) return json({ access_token: "token", expires_in: 1200 });
    if (address.includes("/payment/qr/generate")) return json({ qrcode: "HTTPS://HLK.KZ/TEST", billNumber: "1", homebankLink: "https://homebank.kz/x" });
    if (address.endsWith("/refund")) {
      bank.refunds += 1;
      return bank.refuse ? json({ code: 500 }, 500) : json({ code: 0 });
    }
    if (address.includes("/check-status/")) {
      return bank.status === "waiting"
        ? json({ resultCode: "102", resultMessage: "not found" })
        : json({ resultCode: "100", resultMessage: "ok", transaction: { id: `op-${bank.invoice}`, invoiceID: bank.invoice, amount: bank.amount, currency: "KZT", terminalID: "test-terminal", statusName: bank.status === "paid" ? "CHARGE" : bank.status } });
    }
    return json({}, 404);
  }));
}

export async function prepare() {
  const handle = await getHandle();
  await handle.migrate();
  const { db } = handle;
  await db.insert(t.postPrices).values(PRICES);
  const consentAt = new Date();
  const [reader, stranger] = (await db.insert(t.readers).values([{ phone: "+77010000001", consentAt }, { phone: "+77010000002", consentAt }]).returning()) as [Reader, Reader];
  const [editor, admin] = (await db
    .insert(t.users)
    .values([{ email: "e@example.com", name: "Редактор", role: "editor", passwordHash: "x" }, { email: "a@example.com", name: "Әкімші", role: "admin", passwordHash: "x" }])
    .returning()) as [User, User];
  await settings.saveSettings(editor, { autoApprove: true, kaspiLink: "https://pay.kaspi.kz/pay/test" }, {});
  return { handle, db, reader, stranger, editor, admin };
}

let phones = 100;
export async function newReader(): Promise<Reader> {
  const { db } = await getHandle();
  const [reader] = await db.insert(t.readers).values({ phone: `+7702000${String(++phones).padStart(4, "0")}`, consentAt: new Date() }).returning();
  return reader!;
}

export const fields = {
  rubric: "satu",
  title: "Пішен сатамын, 120 бума",
  text: "Осы жазда шабылған таза пішен, қорада тұр. Өзіміз жүктеп береміз.",
  priceKind: "fixed",
  price: "1 500",
  place: "Аягөз",
  sourceUrl: "",
  contactName: "Асқар",
  contactPhone: "8 701 000 00 01",
  photos: [] as string[],
  video: null as string | null,
};
export type Fields = typeof fields;

let copies = 0;
/** Повтор того же текста модератор отдаёт редактору, поэтому каждое объявление немного своё. */
export const unique = (text: string) => `${text} Қорада ${++copies} бума тұр.`;

export async function submit(owner: Reader, values: Partial<Fields> = {}) {
  const number = await posts.createPost(owner, postInput.parse({ ...fields, text: unique(fields.text), ...values }));
  const mine = await posts.getMine(owner, number);
  if (!mine) throw new Error("нет объявления");
  return mine.post;
}

export async function reload(id: string) {
  const { db } = await getHandle();
  return (await db.select().from(t.posts).where(eq(t.posts.id, id)))[0]!;
}

export async function reloadOrder(id: string) {
  const { db } = await getHandle();
  return (await db.select().from(t.orders).where(eq(t.orders.id, id)))[0]!;
}

export async function talk(postId: string) {
  const { db } = await getHandle();
  return db.select().from(t.postMessages).where(eq(t.postMessages.postId, postId)).orderBy(t.postMessages.id);
}

/** Объявление, которое уже оплатили и показали. */
export async function paidPost(owner: Reader, term = "d3", values: Partial<Fields> = {}) {
  const post = await submit(owner, values);
  const order = await orders.createOrder(owner, post.id, term, "halyk");
  await orders.settle(order.id, { kind: "bank", operationId: `op-${order.invoice}`, payload: {} });
  return { post: await reload(post.id), order: await reloadOrder(order.id) };
}

export const hoursLeft = (post: { expiresAt: Date | null }) => Math.round(((post.expiresAt?.getTime() ?? 0) - Date.now()) / 3_600_000);
