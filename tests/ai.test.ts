import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as t from "@/server/db/tables";
import { saveImage } from "@/server/media";
import * as posts from "@/server/posts/posts";
import { postInput } from "@/server/posts/validation";
import { fields, newReader, prepare, type Reader, reload, submit, talk, unique, useBank } from "./helpers";

/**
 * ИИ-модератор без настоящего ключа: вместо Claude отвечает заготовка.
 * Проверяем, что мы отправляем и что делаем с ответом. Качество самой модели так не проверить.
 */
useBank();
let db: Awaited<ReturnType<typeof prepare>>["db"];
let close: () => Promise<void>;
let reader: Reader;

type Answer = { verdict: "ok" | "ask_author" | "editor"; categories: string[]; message_kk: string; message_ru: string; note_for_editor: string; new_price: number | null; text_addition: string | null };
const good: Answer = { verdict: "ok", categories: [], message_kk: "Бәрі дұрыс.", message_ru: "Всё в порядке.", note_for_editor: "", new_price: null, text_addition: null };
const ai = { answer: good, stop: "end_turn", status: 200, text: null as string | null, before: async () => {}, requests: [] as Record<string, any>[] };

beforeAll(async () => {
  const world = await prepare();
  db = world.db;
  close = world.handle.close;
}, 60_000);

beforeEach(async () => {
  process.env.ANTHROPIC_API_KEY = "test-key";
  Object.assign(ai, { answer: good, stop: "end_turn", status: 200, text: null, before: async () => {}, requests: [] });
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const address = String(url instanceof Request ? url.url : url);
    if (!address.includes("anthropic.com")) return new Response("{}", { status: 404 });
    ai.requests.push(JSON.parse(String(init?.body)));
    await ai.before();
    if (ai.status !== 200) return new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "нет" } }), { status: ai.status, headers: { "Content-Type": "application/json" } });
    return new Response(
      JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", stop_reason: ai.stop, stop_sequence: null, usage: { input_tokens: 900, output_tokens: 80 }, content: [{ type: "text", text: ai.text ?? JSON.stringify(ai.answer) }] }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }));
  reader = await newReader();
});
afterAll(async () => {
  delete process.env.ANTHROPIC_API_KEY;
  vi.unstubAllGlobals();
  await close();
});

const lastCheck = async (postId: string) => (await db.select().from(t.postChecks).where(eq(t.postChecks.postId, postId)).orderBy(t.postChecks.id)).at(-1)!;

describe("запрос к модели", () => {
  it("уходит без имени и телефона, с фото и строгой схемой ответа", async () => {
    const png = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: "#194599" } }).png().toBuffer();
    const path = await saveImage(new File([new Uint8Array(png)], "a.png", { type: "image/png" }));
    await db.insert(t.uploads).values({ path, readerId: reader.id, kind: "photo" });
    const post = await submit(reader, { text: unique("Асқар сатады: пішен таза, қорада тұр, хабарласыңыз 8 701 123 45 67."), photos: [path] });
    // С ИИ фото посмотрено, поэтому чистое объявление идёт сразу к оплате.
    expect(post.status).toBe("awaiting_payment");

    const [request] = ai.requests;
    const words = JSON.stringify(request);
    expect(request).toMatchObject({ model: "claude-haiku-5-5", output_config: { effort: "low", format: { type: "json_schema" } } });
    expect(request?.messages[0].content[0]).toMatchObject({ type: "image", source: { type: "base64", media_type: "image/webp" } });
    expect(words).toContain("[телефон]");
    expect(words).toContain("[имя]");
    expect(words).not.toContain("701 123");
    expect(words).not.toContain("Асқар");
    expect(await lastCheck(post.id)).toMatchObject({ engine: "claude-haiku-5-5", verdict: "ok", tokens: { input: 900, output: 80 } });
  });
  it("пока правилам что-то не нравится, модель не спрашиваем и денег не тратим", async () => {
    expect((await submit(reader, { price: "" })).status).toBe("needs_author");
    expect(ai.requests).toHaveLength(0);
  });
});

describe("что делаем с ответом", () => {
  it("сомнение модели отдаёт объявление редактору вместе с её заметкой", async () => {
    ai.answer = { ...good, verdict: "editor", categories: ["fraud"], note_for_editor: "Бағасы тым төмен" };
    const post = await submit(reader);
    expect(post.status).toBe("in_review");
    expect((await lastCheck(post.id)).note).toBe("Бағасы тым төмен");
  });
  it("вопрос модели уходит автору", async () => {
    ai.answer = { ...good, verdict: "ask_author", message_kk: "Қай ауылда?", message_ru: "В каком селе?" };
    const post = await submit(reader);
    expect(post.status).toBe("needs_author");
    expect((await talk(post.id)).at(-1)?.textRu).toBe("В каком селе?");
  });
  it("одобрение модели не отменяет запрета правил", async () => {
    expect((await submit(reader, { title: "Вейп сатамын арзан", text: unique("Вейп сатамын, жаңа, қорапта тұр, хабарласыңыз.") })).status).toBe("in_review");
  });
  it("текст, который модель предложила дописать, правила смотрят заново", async () => {
    ai.answer = { ...good, verdict: "ask_author" };
    const post = await submit(reader);
    ai.answer = { ...good, text_addition: "Вейп те бар." };
    await posts.sendReply(reader, post.number, "Тағы да жазыңыз: вейп те бар.");
    expect(await reload(post.id)).toMatchObject({ status: "in_review", text: expect.stringContaining("Вейп те бар.") });
  });
  it("цену в раздел без цен модель не добавит", async () => {
    ai.answer = { ...good, verdict: "ask_author" };
    const post = await submit(reader, { rubric: "quttyq", title: "Анамызды құттықтаймыз", text: unique("Ардақты анамызды мерейтойымен құттықтаймыз, аман болсын."), price: "" });
    ai.answer = { ...good, new_price: 500 };
    await posts.sendReply(reader, post.number, "500 болсын");
    expect(await reload(post.id)).toMatchObject({ price: null, status: "awaiting_payment" });
  });
});

describe("когда модель подвела", () => {
  it.each([
    ["ошибка сервиса", { status: 400 }],
    ["отказ отвечать", { stop: "refusal", text: "" }],
    ["ответ оборвался", { stop: "max_tokens", text: '{"verdict":"ok"' }],
    ["ответ не по схеме", { text: '{"verdict":"может быть"}' }],
  ])("%s: решает редактор", async (_name, broken) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    Object.assign(ai, broken);
    const post = await submit(reader);
    expect(post.status).toBe("in_review");
    expect((await lastCheck(post.id)).note).toContain("ИИ жауап бермеді");
  });

  it("автор исправил текст, пока модель читала старый: старый вывод выбрасываем", async () => {
    const post = await submit(reader);
    ai.before = async () => {
      // Во время первой проверки автор присылает новый текст, и он проходит свою.
      ai.before = async () => {};
      ai.answer = { ...good, verdict: "editor" };
      await posts.updatePost(reader, post.number, postInput.parse({ ...fields, text: unique("Мүлде басқа мәтін, енді сиыр сатамын, бағасы төменде.") }));
      ai.answer = good;
    };
    await posts.updatePost(reader, post.number, postInput.parse({ ...fields, text: unique(fields.text) }));
    const fresh = await reload(post.id);
    expect(fresh.text).toContain("Мүлде басқа мәтін");
    expect(fresh.status).toBe("in_review");
  });
});
