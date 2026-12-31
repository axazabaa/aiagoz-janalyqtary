import { randomBytes } from "node:crypto";
import { copyFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import { and, count, eq } from "drizzle-orm";
import { hashPassword } from "../auth/password";
import { STORAGE_DIR } from "../media";
import { getHandle } from "./client";
import * as t from "./tables";
import { ADS, HISTORY, ISSUES, PLACES, RUBRICS, SERVICES } from "./seed/catalog";
import { issue52 } from "./seed/issue-52";
import { issue53 } from "./seed/issue-53";
import { ONLINE } from "./seed/online";
import { PRICES, SAMPLES } from "./seed/posts";
import type { SeedArticle } from "./seed/types";

const media = (name: string) => `/media/seed/${name}.webp`;

/** Галерея дописывается к тексту обычной разметкой, поэтому редактор может её менять. */
const withPhotos = (body: string, photos: SeedArticle["photos"], lang: "kk" | "ru") =>
  photos?.length ? `${body}\n\n${photos.map((photo) => `![${photo[lang]} | ${photo.credit}](${media(photo.name)})`).join("\n")}` : body;

async function copyMedia() {
  const from = path.join(process.cwd(), "seed-media");
  const to = path.join(STORAGE_DIR, "seed");
  await mkdir(to, { recursive: true });
  for (const file of (await readdir(from)).filter((name) => name.endsWith(".webp"))) await copyFile(path.join(from, file), path.join(to, file));
}

const { db, close } = await getHandle();

try {
  await copyMedia();

  const [existing] = await db.select({ n: count() }).from(t.rubrics);
  if (existing?.n) {
    console.log("В базе уже есть данные, повторно не заполняю.");
  } else {
    const email = (process.env.ADMIN_EMAIL || "redaksia@example.com").trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || randomBytes(9).toString("base64url");
    const passwordHash = await hashPassword(password);

    await db.transaction(async (tx) => {
      const rubrics = await tx
        .insert(t.rubrics)
        .values(RUBRICS.map((rubric, sort) => ({ ...rubric, sort })))
        .returning();
      const issues = await tx
        .insert(t.issues)
        .values(ISSUES.map((issue) => ({ ...issue, cover: media(issue.cover) })))
        .returning();
      const rubricId = new Map(rubrics.map((rubric) => [rubric.slug, rubric.id]));

      const toRows = (list: SeedArticle[], number: number) => {
        const issue = issues.find((item) => item.number === number);
        if (!issue) throw new Error(`Нет номера ${number}`);
        // Порядок в списке сохраняется: первая статья самая свежая. 09:00 по Аягозу.
        const start = new Date(`${issue.publishedOn}T09:00:00+05:00`).getTime();
        return list.map(({ rubric, cover, photos, ...article }, i) => {
          const id = rubricId.get(rubric);
          if (!id) throw new Error(`Нет рубрики ${rubric}`);
          return {
            ...article,
            bodyKk: withPhotos(article.bodyKk, photos, "kk"),
            bodyRu: withPhotos(article.bodyRu, photos, "ru"),
            rubricId: id,
            issueId: issue.id,
            cover: cover ? media(cover) : null,
            status: "published" as const,
            publishedAt: new Date(start - i * 60_000),
          };
        });
      };

      await tx.insert(t.articles).values([...toRows(issue53, 53), ...toRows(issue52, 52)]);
      await tx.insert(t.places).values(PLACES.map((place, sort) => ({ ...place, sort })));
      await tx.insert(t.historyEvents).values(HISTORY);
      await tx.insert(t.services).values(SERVICES.map((service, sort) => ({ ...service, sort })));
      await tx.insert(t.ads).values(ADS);
      await tx.insert(t.users).values({ email, name: "Редакция", role: "admin", passwordHash });
    });

    console.log(`Готово: ${issue53.length + issue52.length} статей, ${PLACES.length} мест в справочнике.`);
    console.log(`Вход в редакцию: /redaksia, почта ${email}`);
    if (!process.env.ADMIN_PASSWORD) console.log(`Пароль (показан один раз): ${password}`);
  }

  const [priced] = await db.select({ n: count() }).from(t.postPrices);
  if (!priced?.n) {
    await db.transaction(async (tx) => {
      const rubrics = await tx.select().from(t.rubrics);
      const rows = ONLINE.map(({ rubric, cover, photos, date, ...article }, i) => {
        const id = rubrics.find((item) => item.slug === rubric)?.id;
        if (!id) throw new Error(`Нет рубрики ${rubric}`);
        return {
          ...article,
          bodyKk: withPhotos(article.bodyKk, photos, "kk"),
          bodyRu: withPhotos(article.bodyRu, photos, "ru"),
          rubricId: id,
          cover: cover ? media(cover) : null,
          status: "published" as const,
          publishedAt: new Date(new Date(`${date}T08:00:00+05:00`).getTime() - i * 60_000),
        };
      });
      const added = await tx.insert(t.articles).values(rows).onConflictDoNothing({ target: t.articles.slug }).returning({ id: t.articles.id });

      // Галереи получают только статьи, текст которых редакция ещё не меняла.
      for (const article of [...issue53, ...issue52]) {
        if (!article.photos) continue;
        await tx
          .update(t.articles)
          .set({ bodyKk: withPhotos(article.bodyKk, article.photos, "kk"), bodyRu: withPhotos(article.bodyRu, article.photos, "ru") })
          .where(and(eq(t.articles.slug, article.slug), eq(t.articles.bodyKk, article.bodyKk), eq(t.articles.bodyRu, article.bodyRu)));
      }

      for (const service of SERVICES.filter((item) => ["posts", "moderator", "qr", "diaspora"].includes(item.slug))) {
        await tx.update(t.services).set(service).where(and(eq(t.services.slug, service.slug), eq(t.services.status, "soon")));
      }

      await tx.insert(t.postPrices).values(PRICES);
      const now = Date.now();
      for (const [i, { photos, ...sample }] of SAMPLES.entries()) {
        const publishedAt = new Date(now - i * 47 * 60_000);
        const [post] = await tx
          .insert(t.posts)
          .values({ ...sample, contactName: "Үлгі жазба", status: "published", isSample: true, publishedAt, expiresAt: new Date(now + 90 * 86_400_000) })
          .returning({ id: t.posts.id });
        if (post && photos) {
          await tx.insert(t.postPhotos).values(photos.map((photo, sort) => ({ postId: post.id, path: media(photo.name), credit: photo.credit, sort })));
        }
      }
      console.log(`Добавлено: ${added.length} новостей, ${SAMPLES.length} образцов объявлений, цены.`);
    });
  }
} finally {
  await close();
}
