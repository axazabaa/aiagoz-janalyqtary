import { describe, expect, it } from "vitest";
import { staticAddress } from "@/demo/address";
import { example } from "@/demo/example";
import { addPost, answer, bill, decide, editPost, forget, needsEditor, refund, settle } from "@/demo/flow";
import type { Data } from "@/demo/store";
import { DEMO } from "@/lib/demo";
import { isLive } from "@/lib/post-flow";
import type { Reader } from "@/server/db/schema-posts";
import type { PostInput } from "@/server/posts/validation";

/* Показательная версия живёт в браузере, но идёт по тем же правилам, что и сайт. */

const input = (fields: Partial<PostInput> = {}): PostInput => ({
  rubric: "satu",
  title: "Екі бөлмелі пәтер сатамын",
  text: "Үшінші қабат, жылы, жөндеуден өткен. Мектеп жақын, құжаттары дайын.",
  price: null,
  priceNote: null,
  place: "Аягөз",
  contactName: "Асқар",
  contactPhone: "+77000000000",
  sourceUrl: null,
  photos: [],
  video: null,
  ...fields,
});

function start(): { data: Data; reader: Reader } {
  const data = example();
  const reader: Reader = { id: crypto.randomUUID(), phone: "+77000000000", name: null, isBlocked: false, consentAt: new Date(), createdAt: new Date() };
  data.readers.push(reader);
  data.me = reader.id;
  return { data, reader };
}

describe("показательная версия", () => {
  it("в обычной сборке выключена", () => {
    expect(DEMO).toBe(false);
  });

  it("начинается с примеров, у которых нет телефонов", () => {
    const data = example();
    expect(data.posts.map((post) => post.status)).toEqual(["in_review", "in_review", "awaiting_payment", "published", "awaiting_payment"]);
    expect(data.posts.every((post) => post.contactPhone === null)).toBe(true);
    expect(data.readers.every((reader) => !reader.phone.startsWith("+"))).toBe(true);
    // Обещание лёгких денег отдал редактору сам модератор, а не автор примера.
    const scam = data.posts[1]!;
    expect(data.checks.find((check) => check.postId === scam.id)?.items.map((item) => item.id)).toContain("scam");
    expect(data.orders.map((order) => order.status)).toEqual(["claimed", "paid"]);
    expect(new Set(data.orders.map((order) => order.invoice)).size).toBe(2);
    expect(data.posts.filter((post) => needsEditor(data, post))).toHaveLength(3);
  });

  it("проводит объявление от формы до ленты", () => {
    const { data, reader } = start();
    const post = addPost(data, reader, input());
    expect(post.status).toBe("needs_author");
    expect(reader.name).toBe("Асқар");

    expect(answer(data, reader, post.number, "4,5 млн")).toBe(true);
    expect(post.price).toBe(4_500_000);
    // Снимков нет, замечаний нет: редактор не нужен.
    expect(post.status).toBe("awaiting_payment");

    const order = bill(data, post.id, "d3", "halyk", "https://example.com");
    if (typeof order === "string") throw new Error(order);
    expect(bill(data, post.id, "d3", "halyk", "https://example.com")).toBe(order);
    expect(bill(data, post.id, "jyl", "halyk", "")).toBe("term");
    settle(data, order.id);
    settle(data, order.id);
    expect(order.status).toBe("paid");
    expect(isLive(post)).toBe(true);
    const hours = (post.expiresAt!.getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(71.9);
    expect(hours).toBeLessThanOrEqual(72);

    expect(refund(data, order.id)).toBe(true);
    expect(post.status).toBe("awaiting_payment");
  });

  it("объявление с фото отдаёт редактору и ждёт его решения", () => {
    const { data, reader } = start();
    const post = addPost(data, reader, input({ price: 4_500_000, photos: ["data:image/jpeg;base64,AA"] }));
    expect(post.status).toBe("in_review");
    expect(needsEditor(data, post)).toBe(true);

    expect(decide(data, post.number, "approve", "", post.updatedAt.getTime() - 1)).toBe("stale");
    expect(decide(data, post.number, "approve", "", post.updatedAt.getTime())).toBe("done");
    expect(post.status).toBe("awaiting_payment");
    expect(needsEditor(data, post)).toBe(false);
  });

  it("правка бережёт оплаченное время, а бесплатные дни в платный раздел не переносит", () => {
    const { data, reader } = start();
    const post = addPost(data, reader, input({ rubric: "jerles", title: "Берлиннен сәлем", text: "Туған жерді сағынып, ауылдағы ағайынға сәлем жолдаймын." }));
    expect(isLive(post)).toBe(true);
    expect(editPost(data, reader, post.number, input({ price: 1000 }))).toBe(true);
    expect(post.status).toBe("awaiting_payment");
    expect(post.leftSeconds).toBe(0);
  });

  it("удаляет всё, что связано с читателем", () => {
    const { data, reader } = start();
    const before = data.posts.length;
    addPost(data, reader, input({ photos: ["data:image/jpeg;base64,AA"] }));
    forget(data, reader.id);
    expect(data.posts).toHaveLength(before);
    expect(data.photos.every((photo) => data.posts.some((post) => post.id === photo.postId))).toBe(true);
    expect(data.messages.every((message) => data.posts.some((post) => post.id === message.postId))).toBe(true);
    expect(data.me).toBeNull();
  });

  it("даёт каждой странице с параметрами свой адрес", () => {
    expect(staticAddress("/kk/janalyq?bet=2")).toBe("/kk/janalyq/bet-2");
    expect(staticAddress("/redaksia?kui=draft&bet=2")).toBe("/redaksia/kui-draft_bet-2");
    expect(staticAddress("/redaksia?kui=")).toBe("/redaksia");
    // Эти страницы разбирают параметры сами.
    expect(staticAddress("/kk/jazbalar?aidar=satu")).toBe("/kk/jazbalar?aidar=satu");
    expect(staticAddress("/kk/anyqtamalyq#namaz")).toBe("/kk/anyqtamalyq#namaz");
    expect(staticAddress("https://example.com/?a=1")).toBe("https://example.com/?a=1");
  });
});
