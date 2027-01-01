import { createHash, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { desc, eq } from "drizzle-orm";
import { addDays, fromLocal, localNow } from "../src/lib/time";
import { getHandle } from "../src/server/db/client";
import { SAMPLES } from "../src/server/db/seed/posts";
import * as t from "../src/server/db/tables";

/*
 * Дополняет базу показательной версии выдуманными числами и сотрудниками, чтобы панель не была пустой.
 * Запускает его scripts/demo.mjs, и только для своей временной базы.
 */

const [file] = process.argv.slice(2);
if (!file || !process.env.PGLITE_DIR || process.env.DATABASE_URL) throw new Error("Этот сценарий запускается через npm run demo.");

const DAY = 86_400_000;
const { db, close } = await getHandle();
try {
  const [admin] = await db.select().from(t.users).limit(1);
  if (!admin) throw new Error("В базе нет сотрудника.");

  // Вход для сборщика страниц: токен живёт два часа и нигде, кроме этой временной базы, не действует.
  const token = randomBytes(32).toString("base64url");
  await db.insert(t.sessions).values({ id: createHash("sha256").update(token).digest("hex"), userId: admin.id, expiresAt: new Date(Date.now() + DAY / 12) });
  writeFileSync(file, JSON.stringify({ token }));

  const staff = await db
    .insert(t.users)
    .values([
      { email: "aigul@example.com", name: "Айгүл", role: "editor", passwordHash: "-" },
      { email: "erjan@example.com", name: "Ержан", role: "author", passwordHash: "-" },
    ])
    .returning();
  const [editor, author] = staff;

  const today = localNow(new Date()).date;
  await db.insert(t.siteDays).values(
    Array.from({ length: 30 }, (_, i) => {
      const day = addDays(today, i - 29);
      const weekend = [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
      const visitors = Math.round((150 + i * 4 + 32 * Math.sin(i * 1.7)) * (weekend ? 0.8 : 1) * (i === 29 ? 0.55 : 1));
      return { day, visitors, views: Math.round(visitors * (2.7 + 0.4 * Math.sin(i * 0.9))) };
    }),
  );

  const articles = await db.select({ id: t.articles.id, slug: t.articles.slug, title: t.articles.titleKk }).from(t.articles).orderBy(desc(t.articles.publishedAt));
  await db.insert(t.articleViews).values(articles.map(({ slug }, i) => ({ slug, count: Math.round(820 / (1 + ((i * 7) % articles.length) * 0.3)) })));

  // Черновик и статья на завтра: видно, как в панели выглядит работа, которой на сайте ещё нет.
  const [rubric] = await db.select({ id: t.rubrics.id }).from(t.rubrics).where(eq(t.rubrics.slug, "aqparat")).limit(1);
  if (!rubric) throw new Error("В базе нет рубрик.");
  const shared = { rubricId: rubric.id, author: "Ержан", createdBy: author?.id, updatedBy: author?.id };
  await db.insert(t.articles).values([
    {
      ...shared,
      slug: "ulgi-joba",
      status: "draft",
      titleKk: "Үлгі: автор жазып жатқан мақала",
      titleRu: "Пример: статья, которую ещё пишут",
      leadKk: "Жобаны тек редакция көреді.",
      leadRu: "Черновик видит только редакция.",
      bodyKk: "Автор мәтінді бітірген соң редактор оқып шығып, сайтқа шығарады.\n\n## Аралық тақырып\n\nМәтіннің ішіне сурет, дәйексөз және аралық тақырып қосуға болады.",
      bodyRu: "Когда автор закончит текст, редактор прочитает его и опубликует.\n\n## Подзаголовок\n\nВ текст можно вставить фото, цитату и подзаголовок.",
    },
    {
      ...shared,
      slug: "ulgi-kezek",
      status: "published",
      publishedAt: fromLocal(`${addDays(today, 1)}T09:00`),
      titleKk: "Үлгі: ертеңгі таңға қойылған мақала",
      titleRu: "Пример: статья, назначенная на завтра",
      leadKk: "Уақыты келгенде сайтқа өзі шығады.",
      leadRu: "Выйдет на сайте сама, когда придёт время.",
      bodyKk: "Редактор мақаланың шығатын күні мен сағатын алдын ала қояды.",
      bodyRu: "Редактор заранее выбирает день и час публикации.",
    },
  ]);

  const readers = await db
    .insert(t.readers)
    .values(Array.from({ length: 24 }, (_, i) => ({ phone: `үлгі-${i + 1}`, name: "Үлгі", consentAt: new Date() })))
    .returning({ id: t.readers.id });
  await db.insert(t.posts).values(
    Array.from({ length: 31 }, (_, i) => {
      const { photos: _photos, ...sample } = SAMPLES[i % SAMPLES.length]!;
      return { ...sample, readerId: readers[i % readers.length]!.id, contactName: "Үлгі", status: "removed" as const, removedBy: "reader" as const, views: 20 + ((i * 37) % 110), phoneViews: 1 + ((i * 5) % 9) };
    }),
  );

  const note = (hours: number, userId: string | undefined, action: string, entity: string, meta: Record<string, unknown>) => ({ userId, action, entity, meta, createdAt: new Date(Date.now() - hours * 3_600_000) });
  await db.insert(t.auditLog).values([
    note(2, editor?.id, "post:approve", "post", { number: 12 }),
    note(3, editor?.id, "confirm", "order", { amount: 1200 }),
    note(5, editor?.id, "status:published", "article", { title: articles[0]?.title }),
    note(6, author?.id, "create", "article", { title: articles[0]?.title }),
    note(26, editor?.id, "post:ask", "post", { number: 9 }),
    note(28, author?.id, "update", "article", { title: articles[1]?.title }),
    note(50, admin.id, "create", "issue", { number: 53 }),
    note(52, admin.id, "create", "user", { name: "Айгүл" }),
  ]);
  await db.update(t.users).set({ name: "Бас редактор" }).where(eq(t.users.id, admin.id));
  console.log("Данные для показа добавлены.");
} finally {
  await close();
}
