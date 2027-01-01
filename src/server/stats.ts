import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq, gte, lt, lte, sql } from "drizzle-orm";
import { addDays, localNow } from "@/lib/time";
import { type Actor, assertCan, isEditor } from "./auth/permissions";
import { getDb } from "./db/client";
import { articles } from "./db/schema";
import { articleViews, posts, settings, siteDays, siteVisitors } from "./db/schema-posts";

const BOTS = /bot|crawl|spider|slurp|preview|lighthouse|headless|facebookexternalhit|whatsapp|telegram|curl|wget|python/i;

let salt: { day: string; value: string } | null = null;

/** Соль живёт один день: по вчерашнему отпечатку сегодня уже никого не узнать. */
async function saltOf(day: string): Promise<string> {
  if (salt?.day === day) return salt.value;
  const db = await getDb();
  await db.insert(settings).values({ key: `salt:${day}`, value: randomBytes(16).toString("hex") }).onConflictDoNothing();
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, `salt:${day}`)).limit(1);
  salt = { day, value: String(row?.value) };
  return salt.value;
}

/** Один открытый экран. Человека считаем раз в день, адрес и браузер не сохраняем. */
export async function countVisit(ip: string, agent: string, now = new Date()): Promise<void> {
  if (!agent || BOTS.test(agent)) return;
  const day = localNow(now).date;
  const visitor = createHash("sha256").update(`${await saltOf(day)}|${ip}|${agent}`).digest("base64url").slice(0, 22);
  const db = await getDb();
  const [fresh] = await db.insert(siteVisitors).values({ day, visitor }).onConflictDoNothing().returning({ day: siteVisitors.day });
  await db
    .insert(siteDays)
    .values({ day, views: 1, visitors: fresh ? 1 : 0 })
    .onConflictDoUpdate({ target: siteDays.day, set: { views: sql`${siteDays.views} + 1`, visitors: sql`${siteDays.visitors} + ${fresh ? 1 : 0}` } });
}

/** Просмотр статьи. Несуществующий адрес не считаем, иначе таблицу забили бы мусором. */
export async function countArticleView(slug: string): Promise<void> {
  const db = await getDb();
  const [article] = await db
    .select({ id: articles.id })
    .from(articles)
    .where(and(eq(articles.slug, slug), eq(articles.status, "published"), lte(articles.publishedAt, new Date())))
    .limit(1);
  if (!article) return;
  await db
    .insert(articleViews)
    .values({ slug, count: 1 })
    .onConflictDoUpdate({ target: articleViews.slug, set: { count: sql`${articleViews.count} + 1` } });
}

export type DayStat = { day: string; views: number; visitors: number };

export async function siteStats(actor: Actor, days = 30, now = new Date()) {
  assertCan(isEditor(actor));
  const db = await getDb();
  const today = localNow(now).date;
  const from = addDays(today, 1 - days);
  const [rows, top, [live]] = await Promise.all([
    db.select().from(siteDays).where(gte(siteDays.day, from)),
    db
      .select({ id: articles.id, title: articles.titleKk, views: articleViews.count })
      .from(articleViews)
      .innerJoin(articles, eq(articles.slug, articleViews.slug))
      .orderBy(desc(articleViews.count))
      .limit(10),
    db.select({ n: count(), views: sql<number>`coalesce(sum(${posts.views}), 0)::int`, phones: sql<number>`coalesce(sum(${posts.phoneViews}), 0)::int` }).from(posts).where(eq(posts.isSample, false)),
  ]);
  const byDay = new Map(rows.map((row) => [row.day, row]));
  const list: DayStat[] = Array.from({ length: days }, (_, i) => {
    const day = addDays(from, i);
    return { day, views: byDay.get(day)?.views ?? 0, visitors: byDay.get(day)?.visitors ?? 0 };
  });
  return { days: list, top, posts: live ?? { n: 0, views: 0, phones: 0 } };
}

/** Отпечатки нужны только в свой день. */
export async function forgetVisitors(now = new Date()): Promise<void> {
  const db = await getDb();
  const yesterday = addDays(localNow(now).date, -1);
  await db.delete(siteVisitors).where(lt(siteVisitors.day, yesterday));
  await db.delete(settings).where(and(sql`${settings.key} like 'salt:%'`, lt(settings.key, `salt:${yesterday}`)));
}
