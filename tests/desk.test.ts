import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, toLocal } from "@/lib/time";
import * as articles from "@/server/articles";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { type Actor, ForbiddenError } from "@/server/auth/permissions";
import { type Db, getHandle } from "@/server/db/client";
import * as t from "@/server/db/tables";
import { IssueTakenError, listIssuesForDesk, saveIssue } from "@/server/issues";
import { deleteLetter, letterInput, listLetters, saveLetter, setLetterDone } from "@/server/letters";
import * as staff from "@/server/staff";
import * as stats from "@/server/stats";
import { tidyUp } from "@/server/tidy";
import { articleInput, issueInput, passwordInput, staffInput } from "@/server/validation";

let db: Db;
let admin: Actor;
let editor: Actor;
let author: Actor;
let rubricId: number;

const input = (slug: string, extra: Record<string, unknown> = {}) =>
  articleInput.parse({ slug, rubricId, titleKk: `Тақырып ${slug}`, bodyKk: "Мәтін", ...extra });
const publish = async (slug: string, extra: Record<string, unknown> = {}) => {
  const id = await articles.saveArticle(editor, null, input(slug, extra));
  await articles.setArticleStatus(editor, id, "published");
  return id;
};
const leads = async () => (await db.select({ id: t.articles.id }).from(t.articles).where(eq(t.articles.isLead, true))).map((row) => row.id);

beforeAll(async () => {
  const handle = await getHandle();
  await handle.migrate();
  db = handle.db;
  const [rubric] = await db.insert(t.rubrics).values({ slug: "sport", nameKk: "Спорт", nameRu: "Спорт", masthead: "Sport" }).returning();
  rubricId = rubric!.id;
  const passwordHash = await hashPassword("алғашқы құпия 1");
  const make = async (role: Actor["role"]): Promise<Actor> => {
    const [user] = await db.insert(t.users).values({ email: `${role}@example.com`, name: role, role, passwordHash }).returning();
    return { id: user!.id, role };
  };
  [admin, editor, author] = [await make("admin"), await make("editor"), await make("author")];
});
afterAll(async () => (await getHandle()).close());

describe("главная тема и время выхода", () => {
  it("черновик не отнимает место главной темы, публикация отнимает", async () => {
    const first = await publish("bas-1", { isLead: true });
    const draft = await articles.saveArticle(editor, null, input("bas-2", { isLead: true }));
    expect(await leads()).toEqual(expect.arrayContaining([first, draft]));
    expect((await articles.listArticles("kk")).find((item) => item.isLead)?.slug).toBe("bas-1");
    await articles.setArticleStatus(editor, draft, "published");
    expect(await leads()).toEqual([draft]);
  });

  it("статья на завтра ждёт своего часа и место главной заранее не забирает", async () => {
    const now = await publish("bugin", { isLead: true, publishAt: toLocal(new Date(Date.now() - 2 * 3_600_000)) });
    const later = new Date(Date.now() + 3_600_000);
    const id = await articles.saveArticle(editor, null, input("erten", { isLead: true, publishAt: toLocal(later) }));
    await articles.setArticleStatus(editor, id, "published");
    expect(await articles.getArticle("erten", "kk")).toBeNull();
    expect(await leads()).toContain(now);
    await db.update(t.articles).set({ publishedAt: new Date(Date.now() - 1000) }).where(eq(t.articles.id, id));
    expect((await articles.listArticles("kk")).find((item) => item.isLead)?.slug).toBe("erten");
  });

  it("пустая дата значит «сразу»: черновик её теряет, отложенная статья выходит, вышедшая не сдвигается", async () => {
    const draft = await articles.saveArticle(editor, null, input("kun-1", { publishAt: "2027-12-01T09:00" }));
    await articles.saveArticle(editor, draft, input("kun-1"));
    expect((await articles.getForDesk(editor, draft))?.publishedAt).toBeNull();

    const later = await articles.saveArticle(editor, null, input("kun-2", { publishAt: toLocal(new Date(Date.now() + 86_400_000)) }));
    await articles.setArticleStatus(editor, later, "published");
    expect(await articles.getArticle("kun-2", "kk")).toBeNull();
    await articles.saveArticle(editor, later, input("kun-2"));
    expect(await articles.getArticle("kun-2", "kk")).not.toBeNull();

    const exact = (await articles.getForDesk(editor, later))!.publishedAt!;
    await articles.saveArticle(editor, later, input("kun-2", { publishAt: toLocal(exact) }));
    expect((await articles.getForDesk(editor, later))?.publishedAt?.getTime()).toBe(exact.getTime());
  });

  it("время выхода записывается по часам Аягоза, автор его не назначает", async () => {
    const id = await articles.saveArticle(editor, null, input("uaqyt", { publishAt: "2027-03-01T09:00" }));
    expect((await articles.getForDesk(editor, id))?.publishedAt?.toISOString()).toBe("2027-03-01T04:00:00.000Z");
    const own = await articles.saveArticle(author, null, input("avtor", { publishAt: "2027-03-01T09:00" }));
    expect((await articles.getForDesk(author, own))?.publishedAt).toBeNull();
  });
});

describe("работа над статьёй", () => {
  it("чужую правку молча не затирает", async () => {
    const id = await articles.saveArticle(editor, null, input("birge"));
    const opened = (await articles.getForDesk(editor, id))!.updatedAt.getTime();
    await new Promise((resolve) => setTimeout(resolve, 5));
    await articles.saveArticle(admin, id, input("birge", { titleKk: "Басқа адам жазды" }), opened);
    await expect(articles.saveArticle(editor, id, input("birge"), opened)).rejects.toThrow(articles.StaleError);
    expect((await articles.getForDesk(editor, id))?.titleKk).toBe("Басқа адам жазды");
  });

  it("новый адрес страницы сохраняет счётчик просмотров", async () => {
    const id = await publish("eski-adres");
    await stats.countArticleView("eski-adres");
    await stats.countArticleView("eski-adres");
    await articles.saveArticle(editor, id, input("jana-adres"));
    expect((await articles.listForDesk(editor, { query: "jana-adres" }))[0]?.views).toBe(2);
  });

  it("предпросмотр видят редакция и сам автор, читатель нет", async () => {
    const id = await articles.saveArticle(author, null, input("joba"));
    expect((await articles.getPreview(author, id, "ru"))?.untranslated).toBe(true);
    expect((await articles.getPreview(editor, id, "kk"))?.title).toBe("Тақырып joba");
    await expect(articles.getPreview({ id: admin.id, role: "author" }, id, "kk")).rejects.toThrow(ForbiddenError);
    expect(await articles.getArticle("joba", "kk")).toBeNull();
  });

  it("поиск и страницы работают вместе с вкладкой", async () => {
    expect((await articles.listForDesk(editor, { query: "joba" })).map((row) => row.slug)).toEqual(["joba"]);
    expect(await articles.listForDesk(editor, { query: "joba", status: "published" })).toEqual([]);
    expect(await articles.listForDesk(editor, { page: 50 })).toEqual([]);
    expect(await articles.countArticles({ query: "eski-adres" })).toBe(0);
    expect(await articles.countArticles({ query: "Тақырып jana" })).toBe(1);
  });

  it("русский текст без заголовка и несуществующую дату не принимает", () => {
    const base = { slug: "a", rubricId: 1, titleKk: "Тақырып", bodyKk: "Мәтін" };
    expect(articleInput.safeParse({ ...base, bodyRu: "Текст" }).success).toBe(false);
    expect(articleInput.safeParse({ ...base, publishAt: "2027-02-31T09:00" }).success).toBe(false);
    expect(articleInput.safeParse({ ...base, publishAt: "" }).success).toBe(true);
  });
});

describe("номера газеты", () => {
  const issue = (number: number, totalNumber: number, publishedOn: string) => issueInput.parse({ number: String(number), totalNumber: String(totalNumber), publishedOn });

  it("номер внутри года начинается заново, сквозной не повторяется", async () => {
    await saveIssue(editor, null, issue(53, 11050, "2026-12-26"));
    await saveIssue(editor, null, issue(1, 11051, "2027-01-16"));
    await saveIssue(editor, null, issue(2, 11052, "2027-01-23"));
    await expect(saveIssue(editor, null, issue(1, 11060, "2027-02-06"))).rejects.toThrow(IssueTakenError);
    await expect(saveIssue(editor, null, issue(3, 11051, "2027-02-06"))).rejects.toThrow(IssueTakenError);
    const list = await listIssuesForDesk(editor);
    expect(list.map((item) => item.totalNumber)).toEqual([11052, 11051, 11050]);
    await saveIssue(editor, list[0]!.id, issue(2, 11052, "2027-01-30"));
    expect((await listIssuesForDesk(editor))[0]?.publishedOn).toBe("2027-01-30");
  });
  it("номер, заведённый заранее, читатель видит только со дня выхода", async () => {
    const today = toLocal(new Date()).slice(0, 10);
    await saveIssue(editor, null, issue(7, 12000, today));
    await saveIssue(editor, null, issue(8, 12001, addDays(today, 7)));
    const seen = (await articles.listIssues()).map((item) => item.totalNumber);
    expect(seen).toContain(12000);
    expect(seen).not.toContain(12001);
    expect(await articles.getIssue(12001)).toBeNull();
    expect((await articles.listIssues(true)).map((item) => item.totalNumber)).toContain(12001);
  });
  it("автору номера не доступны", async () => {
    await expect(saveIssue(author, null, issue(9, 11099, "2027-03-06"))).rejects.toThrow(ForbiddenError);
  });
});

describe("сотрудники", () => {
  it("новый сотрудник входит с выданным паролем, повторная почта не проходит", async () => {
    const person = staffInput.parse({ name: "Айгүл С.", email: " Aigul@Example.com ", role: "editor" });
    const { email, password } = await staff.addStaff(admin, person);
    expect(email).toBe("aigul@example.com");
    const [user] = await db.select().from(t.users).where(eq(t.users.email, email));
    expect(await verifyPassword(password, user!.passwordHash)).toBe(true);
    await expect(staff.addStaff(admin, person)).rejects.toThrow("taken");
    const log = await db.select().from(t.auditLog).where(eq(t.auditLog.entityId, user!.id));
    expect(JSON.stringify(log)).not.toContain(password);
  });

  it("редактор сотрудниками не управляет", async () => {
    await expect(staff.listStaff(editor)).rejects.toThrow(ForbiddenError);
    await expect(staff.addStaff(editor, staffInput.parse({ name: "Асқар", email: "x@example.com", role: "admin" }))).rejects.toThrow(ForbiddenError);
    await expect(staff.resetPassword(editor, author.id)).rejects.toThrow(ForbiddenError);
  });

  it("себя и последнего администратора закрыть нельзя", async () => {
    await expect(staff.changeStaff(admin, admin.id, { isActive: false })).rejects.toThrow("self");
    const second = await staff.addStaff(admin, staffInput.parse({ name: "Екінші", email: "ekinshi@example.com", role: "admin" }));
    const [other] = await db.select().from(t.users).where(eq(t.users.email, second.email));
    await staff.changeStaff({ id: other!.id, role: "admin" }, admin.id, { role: "editor" });
    await expect(staff.changeStaff({ id: admin.id, role: "admin" }, other!.id, { isActive: false })).rejects.toThrow("last");
    await staff.changeStaff({ id: other!.id, role: "admin" }, admin.id, { role: "admin" });
  });

  it("закрытый доступ и новый пароль выбрасывают из всех устройств", async () => {
    const session = () => db.insert(t.sessions).values({ id: crypto.randomUUID(), userId: author.id, expiresAt: new Date(Date.now() + 60_000) });
    const open = async () => (await db.select().from(t.sessions).where(eq(t.sessions.userId, author.id))).length;
    await session();
    await staff.changeStaff(admin, author.id, { isActive: false });
    expect(await open()).toBe(0);
    await staff.changeStaff(admin, author.id, { isActive: true });
    await session();
    await staff.resetPassword(admin, author.id);
    expect(await open()).toBe(0);
  });

  it("свой пароль меняется только со старым", async () => {
    await expect(staff.changeOwnPassword(editor, "не тот", "жаңа құпия 123")).rejects.toThrow("password");
    await staff.changeOwnPassword(editor, "алғашқы құпия 1", "жаңа құпия 123");
    const [user] = await db.select().from(t.users).where(eq(t.users.id, editor.id));
    expect(await verifyPassword("жаңа құпия 123", user!.passwordHash)).toBe(true);
    expect(passwordInput.safeParse({ current: "x", next: "қысқа", again: "қысқа" }).success).toBe(false);
    expect(passwordInput.safeParse({ current: "x", next: "жаңа құпия 123", again: "басқа" }).success).toBe(false);
  });

  it("журнал видит только администратор", async () => {
    await expect(staff.listJournal(editor)).rejects.toThrow(ForbiddenError);
    expect((await staff.listJournal(admin))[0]?.who).toBeTruthy();
  });
});

describe("посещаемость", () => {
  const phone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1";
  const noon = new Date("2027-01-05T07:00:00Z");

  it("одного человека считает раз в день, роботов не считает, адрес не хранит", async () => {
    for (let i = 0; i < 3; i++) await stats.countVisit("10.1.1.1", phone, noon);
    await stats.countVisit("10.1.1.2", phone, noon);
    await stats.countVisit("66.249.66.1", "Mozilla/5.0 (compatible; Googlebot/2.1)", noon);
    await stats.countVisit("10.1.1.1", phone, new Date("2027-01-06T07:00:00Z"));
    const { days } = await stats.siteStats(editor, 2, new Date("2027-01-06T08:00:00Z"));
    expect(days).toEqual([{ day: "2027-01-05", views: 4, visitors: 2 }, { day: "2027-01-06", views: 1, visitors: 1 }]);
    expect(JSON.stringify(await db.select().from(t.siteVisitors))).not.toContain("10.1.1");
  });

  it("через два дня отпечатки и соль стираются, числа остаются", async () => {
    await stats.forgetVisitors(new Date("2027-01-08T07:00:00Z"));
    expect(await db.select().from(t.siteVisitors)).toEqual([]);
    expect((await db.select().from(t.settings)).filter((row) => row.key.startsWith("salt:"))).toEqual([]);
    expect(await db.select().from(t.siteDays)).toHaveLength(2);
  });

  it("просмотры несуществующих и неопубликованных статей не копит", async () => {
    await stats.countArticleView("oilan-tabylgan");
    await stats.countArticleView("joba");
    expect((await db.select().from(t.articleViews)).map((row) => row.slug)).toEqual(["jana-adres"]);
  });

  it("самое читаемое идёт по убыванию", async () => {
    for (let i = 0; i < 5; i++) await stats.countArticleView("bas-1");
    expect((await articles.listMostRead("kk", 2)).map((item) => item.slug)).toEqual(["bas-1", "jana-adres"]);
  });
});

describe("письма", () => {
  it("новые сверху, отвеченные внизу, удаляются совсем", async () => {
    const letter = (text: string) => saveLetter(letterInput.parse({ kind: "news", name: "Асқар", contact: "8 701 000 00 01", text }), null);
    await letter("Бірінші хат, он таңбадан артық");
    await letter("Екінші хат, он таңбадан артық");
    const [second, first] = await listLetters(editor);
    await setLetterDone(editor, second!.id, true);
    expect((await listLetters(editor)).map((row) => row.id)).toEqual([first!.id, second!.id]);
    await expect(deleteLetter(author, second!.id)).rejects.toThrow(ForbiddenError);
    await deleteLetter(editor, second!.id);
    expect(await listLetters(editor)).toHaveLength(1);
  });
});

describe("уборка", () => {
  it("проходит все шаги и стирает просроченные входы", async () => {
    await db.insert(t.sessions).values({ id: "eski", userId: editor.id, expiresAt: new Date(Date.now() - 1000) });
    await db.insert(t.loginAttempts).values({ key: "eski", createdAt: new Date(Date.now() - 2 * 86_400_000) });
    await tidyUp();
    expect(await db.select().from(t.sessions).where(eq(t.sessions.id, "eski"))).toEqual([]);
    expect(await db.select().from(t.loginAttempts).where(eq(t.loginAttempts.key, "eski"))).toEqual([]);
  });
});
