import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizePhone } from "@/lib/phone";
import { parseBody } from "@/lib/richtext";
import { getHandle } from "@/server/db/client";
import { PRICES } from "@/server/db/seed/posts";
import * as t from "@/server/db/tables";
import * as rules from "@/server/moderator/rules";
import * as orders from "@/server/payments/orders";
import * as posts from "@/server/posts/posts";
import { postInput } from "@/server/posts/validation";
import * as account from "@/server/reader/account";
import * as settings from "@/server/settings";

Object.assign(process.env, {
  HALYK_MODE: "test",
  HALYK_CLIENT_ID: "test-client",
  HALYK_CLIENT_SECRET: "test-secret",
  HALYK_TERMINAL_ID: "test-terminal",
});
for (const key of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "SMSC_LOGIN"]) delete process.env[key];

type Handle = Awaited<ReturnType<typeof getHandle>>;
type Reader = typeof t.readers.$inferSelect;
type User = typeof t.users.$inferSelect;
let handle: Handle;
let reader: Reader;
let stranger: Reader;
let editor: User;

/** Банк в тестах отвечает заранее заданным образом: в сеть тесты не ходят. */
const bank = { status: "waiting" as "waiting" | "paid", amount: 0, invoice: "" };

beforeAll(async () => {
  handle = await getHandle();
  await handle.migrate();
  const { db } = handle;
  await db.insert(t.postPrices).values(PRICES);
  const consentAt = new Date();
  [reader, stranger] = (await db.insert(t.readers).values([{ phone: "+77010000001", consentAt }, { phone: "+77010000002", consentAt }]).returning()) as [Reader, Reader];
  [editor] = (await db.insert(t.users).values({ email: "e@example.com", name: "Редактор", role: "editor", passwordHash: "x" }).returning()) as [User];
  await settings.saveSettings(editor, { autoApprove: true, kaspiLink: "" }, {});
}, 60_000);

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL | Request) => {
    const address = String(url instanceof Request ? url.url : url);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    if (address.includes("/oauth2/token")) return json({ access_token: "token", expires_in: 1200 });
    if (address.includes("/payment/qr/generate")) return json({ qrcode: "HTTPS://HLK.KZ/TEST", billNumber: "1", homebankLink: "https://homebank.kz/x" });
    if (address.includes("/check-status/")) {
      return bank.status === "paid"
        ? json({ resultCode: "100", resultMessage: "ok", transaction: { id: `op-${bank.invoice}`, invoiceID: bank.invoice, amount: bank.amount, currency: "KZT", terminalID: "test-terminal", statusName: "CHARGE" } })
        : json({ resultCode: "102", resultMessage: "not found" });
    }
    return json({}, 404);
  }));
  bank.status = "waiting";
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await handle.close();
});

const fields = {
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
const submit = async (values: Partial<typeof fields> = {}, owner = reader) => {
  const parsed = postInput.parse({ ...fields, ...values });
  const number = await posts.createPost(owner, parsed);
  const mine = await posts.getMine(owner, number);
  if (!mine) throw new Error("нет объявления");
  return mine.post;
};
const reload = async (id: string) => (await handle.db.select().from(t.posts).where(eq(t.posts.id, id)))[0]!;
const order = (postId: string) => orders.createOrder(reader, postId, "d3", "halyk");

describe("правила модератора", () => {
  it("обычное объявление проходит и ждёт оплату", async () => {
    expect((await submit()).status).toBe("awaiting_payment");
  });
  it("запрещённое не проходит само", async () => {
    const post = await submit({ title: "Насвай және вейп сатамын", text: "Көтерме бағамен насвай мен вейп сатамын, жеткізіп беремін." });
    expect(["needs_author", "in_review"]).toContain(post.status);
  });
  it("просьба перевести деньги на карту уходит человеку", async () => {
    const post = await submit({ title: "Көмек керек, ақша аударыңыз", text: "Картаға ақша аударыңыз: 4400 4300 1234 5678, өтінемін көмектесіңіз." });
    expect(["needs_author", "in_review"]).toContain(post.status);
  });
  it("земляки публикуются бесплатно", async () => {
    const post = await submit({ rubric: "jerles", title: "Анталиядан ауылға сәлем", text: "Жиырма жылдан бері осындамын, газеттің ескі сандарын сақтап жүрмін.", place: "Түркия" });
    expect(post.status).toBe("published");
    expect(post.expiresAt!.getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
  });
  it("цену понимает в разных записях", () => {
    expect(rules.parseAmount("1 500 теңге")).toBe(1500);
    expect(rules.parseAmount("бағасы жоқ")).toBeNull();
  });
});

describe("оплата", () => {
  it("деньги включают объявление ровно на оплаченный срок, повторное уведомление ничего не добавляет", async () => {
    const post = await submit();
    const bill = await order(post.id);
    Object.assign(bank, { status: "paid", amount: bill.amount, invoice: bill.invoice });
    const paid = await orders.refreshOrder({ ...bill, checkedAt: null });
    expect(paid.status).toBe("paid");
    const live = await reload(post.id);
    expect(live.status).toBe("published");
    const first = live.expiresAt!.getTime();
    expect(Math.round((first - Date.now()) / 3_600_000)).toBe(72);

    await orders.onBankNotice(bill.invoice, { code: "ok" });
    await orders.onBankNotice(bill.invoice, { code: "ok" });
    await orders.settle(bill.id, { kind: "bank", operationId: "again", payload: {} });
    expect((await reload(post.id)).expiresAt!.getTime()).toBe(first);
  });

  it("чужому уведомлению без подтверждения банка не верит", async () => {
    const post = await submit();
    const bill = await order(post.id);
    await orders.onBankNotice(bill.invoice, { code: "ok", amount: bill.amount });
    expect((await reload(post.id)).status).toBe("awaiting_payment");
  });

  it("неполная сумма объявление не включает", async () => {
    const post = await submit();
    const bill = await order(post.id);
    Object.assign(bank, { status: "paid", amount: bill.amount - 100, invoice: bill.invoice });
    await orders.refreshOrder({ ...bill, checkedAt: null });
    expect((await reload(post.id)).status).toBe("awaiting_payment");
  });

  it("оплата снятого объявления помечается на возврат", async () => {
    const post = await submit();
    const bill = await order(post.id);
    await posts.removeMine(reader, post.number);
    Object.assign(bank, { status: "paid", amount: bill.amount, invoice: bill.invoice });
    expect((await orders.refreshOrder({ ...bill, checkedAt: null })).status).toBe("refund_due");
    expect((await reload(post.id)).status).toBe("removed");
  });

  it("цену берёт с сервера, чужое объявление оплатить не даёт", async () => {
    const post = await submit();
    expect((await order(post.id)).amount).toBe(1200);
    await expect(orders.createOrder(stranger, post.id, "d3", "halyk")).rejects.toThrow();
  });
});

describe("доступ", () => {
  it("чужое объявление нельзя открыть, изменить или снять", async () => {
    const post = await submit();
    expect(await posts.getMine(stranger, post.number)).toBeNull();
    await posts.removeMine(stranger, post.number).catch(() => {});
    expect((await reload(post.id)).status).toBe("awaiting_payment");
  });
  it("чужую фотографию в объявление не вставить", async () => {
    await handle.db.insert(t.uploads).values({ path: "/media/posts/chuzhoe.webp", readerId: stranger.id, kind: "photo" });
    await expect(submit({ photos: ["/media/posts/chuzhoe.webp"] })).rejects.toThrow();
  });
  it("неоплаченное объявление в ленте не видно, телефон в ленту не попадает", async () => {
    const post = await submit({ title: "Көрінбейтін жазба керек" }, stranger);
    const feed = await posts.listLivePosts({ limit: 100 });
    expect(feed.some((item) => item.number === post.number)).toBe(false);
    expect(JSON.stringify(feed)).not.toContain("+7701");
  });
  it("больше десяти объявлений в сутки не принимает", async () => {
    const [busy] = (await handle.db.insert(t.readers).values({ phone: "+77010000003", consentAt: new Date() }).returning()) as [Reader];
    for (let i = 0; i < posts.POSTS_PER_DAY; i++) await submit({}, busy);
    await expect(submit({}, busy)).rejects.toThrow("limit");
  });
  it("автор статей к объявлениям и оплатам не допущен", async () => {
    const writer = { ...editor, role: "author" as const };
    await expect(posts.listPostsForDesk(writer, "all")).rejects.toThrow();
    await expect(orders.listOrders(writer)).rejects.toThrow();
  });
});

describe("вход по коду", () => {
  it("верный код пускает один раз, неверный не пускает", async () => {
    const asked = await account.requestCode("+77010000009", "10.0.0.1");
    if (asked.state !== "test") throw new Error(asked.state);
    expect(await account.confirmCode("+77010000009", "нет")).toBeNull();
    const token = await account.confirmCode("+77010000009", asked.code);
    expect(token).toBeTruthy();
    expect(await account.confirmCode("+77010000009", asked.code)).toBeNull();
  });
  it("телефон приводит к одному виду", () => {
    for (const value of ["8 701 123 45 67", "+7 (701) 123-45-67", "7011234567"]) expect(normalizePhone(value)).toBe("+77011234567");
    expect(normalizePhone("12345")).toBeNull();
  });
});

describe("галерея в статье", () => {
  it("принимает только свои файлы", () => {
    expect(parseBody("![Подпись | Автор](/media/seed/a.webp)\n![](/media/seed/b.webp)")).toEqual([
      { type: "photos", photos: [{ path: "/media/seed/a.webp", caption: "Подпись", credit: "Автор" }, { path: "/media/seed/b.webp" }] },
    ]);
    expect(parseBody("![x](https://evil.example/a.png)")[0]?.type).toBe("paragraph");
  });
});
