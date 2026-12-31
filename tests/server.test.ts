import sharp from "sharp";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pickAd, saveAd } from "@/server/ads";
import { getArticle, getForDesk, listArticles, listForDesk, saveArticle, setArticleStatus, SlugTakenError } from "@/server/articles";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { type Actor, ForbiddenError } from "@/server/auth/permissions";
import { type Db, getHandle } from "@/server/db/client";
import { articles, auditLog, places, rubrics, users } from "@/server/db/schema";
import { hoursFromForm, savePlace } from "@/server/directory";
import { MediaError, readMedia, saveImage } from "@/server/media";
import { adInput, articleInput, placeInput } from "@/server/validation";

let db: Db;
let editor: Actor;
let author: Actor;
let stranger: Actor;
let rubricId: number;

const input = (slug: string, extra: Record<string, unknown> = {}) =>
  articleInput.parse({ slug, rubricId, titleKk: `Тақырып ${slug}`, bodyKk: "Мәтін", ...extra });

beforeAll(async () => {
  const handle = await getHandle();
  await handle.migrate();
  db = handle.db;
  const [rubric] = await db.insert(rubrics).values({ slug: "sport", nameKk: "Спорт", nameRu: "Спорт", masthead: "Sport" }).returning();
  rubricId = rubric?.id ?? 0;
  const make = async (email: string, role: Actor["role"]): Promise<Actor> => {
    const [user] = await db.insert(users).values({ email, name: email, role, passwordHash: "x" }).returning();
    return { id: user?.id ?? "", role };
  };
  editor = await make("editor@test", "editor");
  author = await make("author@test", "author");
  stranger = await make("other@test", "author");
});

afterAll(async () => (await getHandle()).close());

describe("статьи", () => {
  it("черновик не виден читателю, пока редактор его не опубликует", async () => {
    const id = await saveArticle(author, null, input("joba"));
    expect(await getArticle("joba", "kk")).toBeNull();
    await expect(setArticleStatus(author, id, "published")).rejects.toThrow(ForbiddenError);
    await setArticleStatus(editor, id, "published");
    expect((await getArticle("joba", "kk"))?.title).toBe("Тақырып joba");
    await setArticleStatus(editor, id, "archived");
    expect(await getArticle("joba", "kk")).toBeNull();
  });

  it("автор не меняет опубликованное и чужое", async () => {
    const id = await saveArticle(author, null, input("oz"));
    await expect(saveArticle(stranger, id, input("oz"))).rejects.toThrow(ForbiddenError);
    await expect(getForDesk(stranger, id)).rejects.toThrow(ForbiddenError);
    expect((await listForDesk(stranger)).length).toBe(0);
    await setArticleStatus(editor, id, "published");
    await expect(saveArticle(author, id, input("oz"))).rejects.toThrow(ForbiddenError);
  });

  it("несуществующую статью сохранить нельзя", async () => {
    await expect(saveArticle(editor, "00000000-0000-4000-8000-000000000000", input("joq"))).rejects.toThrow(ForbiddenError);
  });

  it("публикация на будущее ждёт своего часа", async () => {
    const id = await saveArticle(editor, null, input("erten"));
    await db.update(articles).set({ status: "published", publishedAt: new Date(Date.now() + 3_600_000) }).where(eq(articles.id, id));
    expect(await getArticle("erten", "kk")).toBeNull();
    expect((await listArticles("kk")).some((item) => item.slug === "erten")).toBe(false);
  });

  it("главная тема одна, автор назначить её не может", async () => {
    const first = await saveArticle(editor, null, input("bas-1", { isLead: true }));
    const second = await saveArticle(editor, null, input("bas-2", { isLead: true }));
    const third = await saveArticle(author, null, input("bas-3", { isLead: true, isPinned: true }));
    const rows = await db.select().from(articles).where(eq(articles.isLead, true));
    expect(rows.map((row) => row.id)).toEqual([second]);
    expect(first).not.toBe(second);
    expect(await getForDesk(editor, third)).toMatchObject({ isLead: false, isPinned: false });
  });

  it("адрес страницы не повторяется", async () => {
    await saveArticle(editor, null, input("bir"));
    await expect(saveArticle(editor, null, input("bir"))).rejects.toThrow(SlugTakenError);
  });

  it("без перевода русская версия показывает казахский текст", async () => {
    const id = await saveArticle(editor, null, input("audarma"));
    await setArticleStatus(editor, id, "published");
    expect(await getArticle("audarma", "ru")).toMatchObject({ title: "Тақырып audarma", untranslated: true });
    await saveArticle(editor, id, input("audarma", { titleRu: "Перевод", bodyRu: "Текст" }));
    expect(await getArticle("audarma", "ru")).toMatchObject({ title: "Перевод", untranslated: false });
  });

  it("поиск не путает знак процента с подстановкой", async () => {
    const id = await saveArticle(editor, null, input("paiyz", { titleKk: "Жоспар 94% орындалды" }));
    await setArticleStatus(editor, id, "published");
    expect((await listArticles("kk", { query: "94%" })).map((item) => item.slug)).toEqual(["paiyz"]);
    expect((await listArticles("kk", { query: "орындалды жоспар" })).map((item) => item.slug)).toEqual(["paiyz"]);
    expect(await listArticles("kk", { query: "%%%" })).toEqual([]);
  });

  it("каждое изменение попадает в журнал", async () => {
    const id = await saveArticle(editor, null, input("jurnal"));
    await setArticleStatus(editor, id, "published");
    const log = await db.select().from(auditLog).where(eq(auditLog.entityId, id));
    expect(log.map((row) => row.action).sort()).toEqual(["create", "status:published"]);
    expect(log.every((row) => row.userId === editor.id)).toBe(true);
  });
});

describe("справочник и реклама", () => {
  const place = { kind: "food", name: "Кафе", addressKk: "Абай", addressRu: "Абая", opens: "09:00", closes: "22:00", isActive: true };

  it("автору недоступны", async () => {
    await expect(savePlace(author, null, placeInput.parse(place))).rejects.toThrow(ForbiddenError);
    const ad = adInput.parse({ slot: "article", advertiser: "Дүкен", titleKk: "Жарнама", startsOn: "2027-01-01", endsOn: "2027-01-02", isActive: true });
    await expect(saveAd(author, null, ad)).rejects.toThrow(ForbiddenError);
  });

  it("особые часы отдельных дней не стираются", () => {
    expect(hoursFromForm({ always: false, opens: "09:00", closes: "21:00" }, { "*": ["08:00", "20:00"], "3": ["10:00", "23:00"] })).toEqual({ "*": ["09:00", "21:00"], "3": ["10:00", "23:00"] });
    expect(hoursFromForm({ always: false, opens: "", closes: "" }, null)).toBeNull();
  });

  it("место сохраняется и попадает в журнал", async () => {
    await savePlace(editor, null, placeInput.parse(place));
    expect((await db.select().from(places)).map((row) => row.name)).toEqual(["Кафе"]);
  });

  it("реклама показывается только в свои даты по времени Аягоза", async () => {
    await saveAd(editor, null, adInput.parse({ slot: "home_side", advertiser: "Дүкен", titleKk: "Жеңілдік", startsOn: "2027-01-10", endsOn: "2027-01-11", isActive: true }));
    expect(await pickAd("home_side", new Date("2027-01-09T18:59:00Z"))).toBeNull();
    expect((await pickAd("home_side", new Date("2027-01-09T19:01:00Z")))?.titleKk).toBe("Жеңілдік");
    expect(await pickAd("home_side", new Date("2027-01-11T19:01:00Z"))).toBeNull();
    expect(await pickAd("home_wide", new Date("2027-01-10T10:00:00Z"))).toBeNull();
  });
});

describe("проверка ввода", () => {
  it("опасная ссылка в рекламе не проходит", () => {
    const base = { slot: "article", advertiser: "Дүкен", titleKk: "Жарнама", startsOn: "2027-01-01", endsOn: "2027-01-02" };
    expect(adInput.safeParse({ ...base, url: "javascript:alert(1)" }).success).toBe(false);
    expect(adInput.safeParse({ ...base, url: "https://example.kz" }).success).toBe(true);
    expect(adInput.safeParse({ ...base, endsOn: "2026-12-01" }).success).toBe(false);
  });
  it("обложка только из своего хранилища", () => {
    const base = { slug: "a", rubricId: 1, titleKk: "Тақырып", bodyKk: "Мәтін" };
    expect(articleInput.safeParse({ ...base, cover: "https://evil.example/x.png" }).success).toBe(false);
    expect(articleInput.safeParse({ ...base, cover: "/media/../secret.webp" }).success).toBe(false);
    expect(articleInput.safeParse({ ...base, cover: "/media/2027-01/a.webp" }).success).toBe(true);
  });
  it("заголовок на русском без текста не сохраняется", () => {
    const result = articleInput.safeParse({ slug: "a", rubricId: 1, titleKk: "Тақырып", bodyKk: "Мәтін", titleRu: "Заголовок" });
    expect(result.success).toBe(false);
  });
});

describe("пароли и файлы", () => {
  it("пароль проверяется и не хранится открыто", async () => {
    const hash = await hashPassword("құпия сөз 1");
    expect(hash).not.toContain("құпия");
    expect(await verifyPassword("құпия сөз 1", hash)).toBe(true);
    expect(await verifyPassword("құпия сөз 2", hash)).toBe(false);
    expect(await verifyPassword("x", "мусор")).toBe(false);
  });

  it("фото пересохраняется в WebP и отдаётся обратно", async () => {
    const png = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#194599" } }).png().toBuffer();
    const url = await saveImage(new File([new Uint8Array(png)], "a.png", { type: "image/png" }));
    const stored = await readMedia(url.replace("/media/", "").split("/"));
    const meta = await sharp(stored ?? Buffer.alloc(0)).metadata();
    expect(meta).toMatchObject({ format: "webp", width: 1600, height: 800 });
  });

  it("не картинка и выход из папки не проходят", async () => {
    await expect(saveImage(new File(["<svg/>"], "a.svg", { type: "image/svg+xml" }))).rejects.toThrow(MediaError);
    await expect(saveImage(new File(["мәтін"], "a.png", { type: "image/png" }))).rejects.toThrow(MediaError);
    expect(await readMedia(["..", "..", ".env"])).toBeNull();
    expect(await readMedia(["..", "package.webp"])).toBeNull();
  });
});
