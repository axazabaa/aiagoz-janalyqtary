import { stat } from "node:fs/promises";
import { count, eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizePhone } from "@/lib/phone";
import { safeNext } from "@/lib/safe-next";
import * as t from "@/server/db/tables";
import { limited } from "@/server/limits";
import { findMedia, mediaSegments, saveImage } from "@/server/media";
import * as posts from "@/server/posts/posts";
import * as account from "@/server/reader/account";
import { newReader, paidPost, prepare, type Reader, reload, sms, stubNetwork, submit, useBank } from "./helpers";

useBank();
let db: Awaited<ReturnType<typeof prepare>>["db"];
let close: () => Promise<void>;
let reader: Reader;

beforeAll(async () => {
  const world = await prepare();
  db = world.db;
  close = world.handle.close;
}, 60_000);
beforeEach(async () => {
  stubNetwork();
  reader = await newReader();
});
afterEach(() => {
  delete process.env.SMSC_LOGIN;
  delete process.env.SMSC_PASSWORD;
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await close();
});

const photo = async () => {
  const png = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#194599" } }).png().toBuffer();
  return saveImage(new File([new Uint8Array(png)], "a.png", { type: "image/png" }));
};
const exists = async (url: string) => Boolean(await findMedia(mediaSegments(url)));

describe("вход по коду", () => {
  it("верный код пускает один раз, неверный не пускает", async () => {
    const asked = await account.requestCode("+77010000009", "10.0.0.1");
    if (asked.state !== "test") throw new Error(asked.state);
    expect(await account.confirmCode("+77010000009", "нет")).toBeNull();
    expect(await account.confirmCode("+77010000009", asked.code)).toBeTruthy();
    expect(await account.confirmCode("+77010000009", asked.code)).toBeNull();
  });

  it("пятьдесят попыток разом не дают перебрать код", async () => {
    const phone = "+77010000010";
    const asked = await account.requestCode(phone, "10.0.0.2");
    if (asked.state !== "test") throw new Error(asked.state);
    const wrong = asked.code === "000000" ? "111111" : "000000";
    await Promise.all(Array.from({ length: 50 }, () => account.confirmCode(phone, wrong)));
    const [row] = await db.select().from(t.readerCodes).where(eq(t.readerCodes.phone, phone));
    expect(row?.attempts).toBe(5);
    expect(await account.confirmCode(phone, asked.code)).toBeNull();
  });

  it("второй код раньше минуты не отправляет, неудачную отправку не засчитывает", async () => {
    Object.assign(process.env, { SMSC_LOGIN: "x", SMSC_PASSWORD: "y" });
    const phone = "+77010000011";
    sms.broken = true;
    expect((await account.requestCode(phone, "10.0.0.3")).state).toBe("unavailable");
    sms.broken = false;
    expect((await account.requestCode(phone, "10.0.0.3")).state).toBe("sent");
    expect((await account.requestCode(phone, "10.0.0.3")).state).toBe("wait");
    expect(sms.sent).toHaveLength(1);
  });

  it("с одного адреса засыпать людей кодами нельзя", async () => {
    Object.assign(process.env, { SMSC_LOGIN: "x", SMSC_PASSWORD: "y" });
    const states: string[] = [];
    for (let i = 0; i < 17; i++) states.push((await account.requestCode(`+7701200${String(i).padStart(4, "0")}`, "10.0.0.4")).state);
    expect(states.filter((state) => state === "sent")).toHaveLength(15);
    expect(states.at(-1)).toBe("throttled");
  });

  it("телефон приводит к одному виду, земляков из-за границы тоже пускает", () => {
    for (const value of ["8 701 123 45 67", "+7 (701) 123-45-67", "7011234567"]) expect(normalizePhone(value)).toBe("+77011234567");
    expect(normalizePhone("8 916 123-45-67")).toBe("+79161234567");
    expect(normalizePhone("+49 151 23456789")).toBe("+4915123456789");
    expect(normalizePhone("+90 532 123 45 67")).toBe("+905321234567");
    expect(normalizePhone("12345")).toBeNull();
    expect(normalizePhone("8 301 123 45 67")).toBeNull();
  });

  it("после входа возвращает только на свои страницы", () => {
    expect(safeNext("/kk/jazba-beru?aidar=satu", "/kk")).toBe("/kk/jazba-beru?aidar=satu");
    for (const value of ["https://evil.example", "//evil.example", "/kk/..//evil.example", "/kk//evil.example", "/redaksia", undefined]) expect(safeNext(value, "/kk")).toBe("/kk");
  });
});

describe("ограничение частоты", () => {
  it("считает в своём окне и не мешает другим ключам", async () => {
    for (let i = 0; i < 3; i++) expect(await limited("a", 3, 60)).toBe(false);
    expect(await limited("a", 3, 60)).toBe(true);
    expect(await limited("b", 3, 60)).toBe(false);
  });
});

describe("удаление своих данных", () => {
  it("стирает телефон, тексты, переписку и файлы, счёт остаётся без имени", async () => {
    const [kept, spare] = [await photo(), await photo()];
    await db.insert(t.uploads).values([{ path: kept, readerId: reader.id, kind: "photo" }, { path: spare, readerId: reader.id, kind: "photo" }]);
    const plain = await submit(reader, { photos: [kept] });
    const { post: paid, order } = await paidPost(reader);
    const phone = reader.phone;

    await account.forgetReader(reader.id);

    const [left] = await db.select().from(t.readers).where(eq(t.readers.id, reader.id));
    expect(left?.phone).toBe(`deleted:${reader.id}`);
    expect(left?.name).toBeNull();
    expect(await db.select().from(t.posts).where(eq(t.posts.id, plain.id))).toEqual([]);
    expect(await reload(paid.id)).toMatchObject({ status: "removed", text: "", contactPhone: null, contactName: "–" });
    expect((await db.select({ n: count() }).from(t.postMessages).where(eq(t.postMessages.postId, paid.id)))[0]?.n).toBe(0);
    expect((await db.select().from(t.orders).where(eq(t.orders.id, order.id)))[0]).toMatchObject({ status: "paid", amount: 1200 });
    expect(await exists(kept)).toBe(false);
    expect(await exists(spare)).toBe(false);

    // Тот же человек может прийти снова и начать с чистого листа.
    const asked = await account.requestCode(phone, "10.0.0.5");
    if (asked.state !== "test") throw new Error(asked.state);
    const again = await account.confirmCode(phone, asked.code);
    expect(again?.reader.id).not.toBe(reader.id);
  });

  it("без оплат не остаётся ничего", async () => {
    await submit(reader);
    await account.forgetReader(reader.id);
    expect(await db.select().from(t.readers).where(eq(t.readers.id, reader.id))).toEqual([]);
    expect(await db.select().from(t.posts).where(eq(t.posts.readerId, reader.id))).toEqual([]);
  });
});

describe("уборка", () => {
  it("брошенные файлы убирает через два дня, нужные не трогает", async () => {
    const [used, lost, fresh] = [await photo(), await photo(), await photo()];
    const old = new Date(Date.now() - 3 * 86_400_000);
    await db.insert(t.uploads).values([{ path: used, readerId: reader.id, kind: "photo", createdAt: old }, { path: lost, readerId: reader.id, kind: "photo", createdAt: old }, { path: fresh, readerId: reader.id, kind: "photo" }]);
    await submit(reader, { photos: [used] });
    await posts.cleanUploads();
    expect([await exists(used), await exists(lost), await exists(fresh)]).toEqual([true, false, true]);
  });
  it("файлы вне хранилища не удалить", async () => {
    const { removeMedia } = await import("@/server/media");
    await removeMedia(["/media/../../package.json", "/media/seed/kesene.webp"]);
    expect((await stat("package.json")).isFile()).toBe(true);
  });
});
