import { and, asc, count, desc, eq, gte, ilike, isNotNull, lte, ne, or, type SQL } from "drizzle-orm";
import { type Locale, localNow } from "@/lib/time";
import { type Actor, assertCan, canEditArticle, canPublish, isEditor } from "./auth/permissions";
import { getDb } from "./db/client";
import { type Article, articles, auditLog, issues, rubrics } from "./db/schema";
import { articleViews } from "./db/schema-posts";
import type { ArticleInput } from "./validation";

export type ArticleCard = {
  slug: string;
  title: string;
  lead: string;
  cover: string | null;
  coverFocus: string;
  isLead: boolean;
  isPinned: boolean;
  publishedAt: Date;
  rubric: { slug: string; name: string };
  issueNumber: number | null;
};

export type ArticleFull = ArticleCard & {
  id: string;
  body: string;
  author: string | null;
  source: string | null;
  sourceUrl: string | null;
  caption: string | null;
  updatedAt: Date;
  issue: { number: number; totalNumber: number; publishedOn: string } | null;
  /** Перевода ещё нет, показан казахский текст. */
  untranslated: boolean;
};

/** Для списков берём только то, что видно на карточке: тексты статей длинные, а списков на главной много. */
const card = {
  slug: articles.slug,
  titleKk: articles.titleKk,
  titleRu: articles.titleRu,
  leadKk: articles.leadKk,
  leadRu: articles.leadRu,
  cover: articles.cover,
  coverFocus: articles.coverFocus,
  isLead: articles.isLead,
  isPinned: articles.isPinned,
  publishedAt: articles.publishedAt,
  createdAt: articles.createdAt,
  rubricSlug: rubrics.slug,
  rubricKk: rubrics.nameKk,
  rubricRu: rubrics.nameRu,
  issueNumber: issues.number,
};
type CardRow = Pick<Article, "slug" | "titleKk" | "titleRu" | "leadKk" | "leadRu" | "cover" | "coverFocus" | "isLead" | "isPinned" | "publishedAt" | "createdAt"> & {
  rubricSlug: string;
  rubricKk: string;
  rubricRu: string;
  issueNumber: number | null;
};
type Row = {
  article: Article;
  rubric: typeof rubrics.$inferSelect;
  issue: typeof issues.$inferSelect | null;
};

/** Опубликованные материалы, время которых уже наступило (можно ставить публикацию на завтра). */
const isLive = () => and(eq(articles.status, "published"), lte(articles.publishedAt, new Date()));

function toCard(row: CardRow, locale: Locale): ArticleCard {
  const ru = locale === "ru" && Boolean(row.titleRu);
  return {
    slug: row.slug,
    title: ru ? (row.titleRu ?? row.titleKk) : row.titleKk,
    lead: ru ? (row.leadRu ?? "") : row.leadKk,
    cover: row.cover,
    coverFocus: row.coverFocus,
    isLead: row.isLead,
    isPinned: row.isPinned,
    publishedAt: row.publishedAt ?? row.createdAt,
    rubric: { slug: row.rubricSlug, name: locale === "ru" ? row.rubricRu : row.rubricKk },
    issueNumber: row.issueNumber,
  };
}

export type ListFilter = {
  rubric?: string;
  issueTotalNumber?: number;
  query?: string;
  limit?: number;
  offset?: number;
};

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);

function filterOf(filter: ListFilter): SQL | undefined {
  const where: (SQL | undefined)[] = [isLive()];
  if (filter.rubric) where.push(eq(rubrics.slug, filter.rubric));
  if (filter.issueTotalNumber) where.push(eq(issues.totalNumber, filter.issueTotalNumber));

  // Каждое слово запроса должно встретиться хотя бы в одном из полей.
  const words = (filter.query ?? "").trim().slice(0, 80).split(/\s+/).filter(Boolean).slice(0, 6);
  for (const word of words) {
    const pattern = `%${escapeLike(word)}%`;
    where.push(
      or(
        ilike(articles.titleKk, pattern),
        ilike(articles.titleRu, pattern),
        ilike(articles.leadKk, pattern),
        ilike(articles.leadRu, pattern),
        ilike(articles.bodyKk, pattern),
        ilike(articles.bodyRu, pattern),
      ),
    );
  }
  return and(...where);
}

export async function listArticles(locale: Locale, filter: ListFilter = {}): Promise<ArticleCard[]> {
  const db = await getDb();
  const rows = await db
    .select(card)
    .from(articles)
    .innerJoin(rubrics, eq(rubrics.id, articles.rubricId))
    .leftJoin(issues, eq(issues.id, articles.issueId))
    .where(filterOf(filter))
    .orderBy(desc(articles.publishedAt), asc(articles.slug))
    .limit(Math.min(filter.limit ?? 24, 100))
    .offset(filter.offset ?? 0);
  return rows.map((row) => toCard(row, locale));
}

export async function countArticles(filter: ListFilter = {}): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(articles)
    .innerJoin(rubrics, eq(rubrics.id, articles.rubricId))
    .leftJoin(issues, eq(issues.id, articles.issueId))
    .where(filterOf(filter));
  return row?.n ?? 0;
}

/** Самое читаемое среди свежего: за всё время впереди навсегда остались бы старые статьи. */
export async function listMostRead(locale: Locale, limit: number, days = 30): Promise<ArticleCard[]> {
  const db = await getDb();
  const rows = await db
    .select(card)
    .from(articles)
    .innerJoin(articleViews, eq(articleViews.slug, articles.slug))
    .innerJoin(rubrics, eq(rubrics.id, articles.rubricId))
    .leftJoin(issues, eq(issues.id, articles.issueId))
    .where(and(isLive(), gte(articles.publishedAt, new Date(Date.now() - days * 86_400_000))))
    .orderBy(desc(articleViews.count), desc(articles.publishedAt))
    .limit(limit);
  return rows.map((row) => toCard(row, locale));
}

function toFull({ article, rubric, issue }: Row, locale: Locale): ArticleFull {
  const ru = locale === "ru" && Boolean(article.titleRu);
  return {
    ...toCard({ ...article, rubricSlug: rubric.slug, rubricKk: rubric.nameKk, rubricRu: rubric.nameRu, issueNumber: issue?.number ?? null }, locale),
    id: article.id,
    body: ru ? (article.bodyRu ?? "") : article.bodyKk,
    author: article.author,
    source: article.source,
    sourceUrl: article.sourceUrl,
    caption: ru ? article.captionRu : article.captionKk,
    updatedAt: article.updatedAt,
    issue: issue && {
      number: issue.number,
      totalNumber: issue.totalNumber,
      publishedOn: issue.publishedOn,
    },
    untranslated: locale === "ru" && !article.titleRu,
  };
}

async function loadFull(where: SQL | undefined): Promise<Row | null> {
  const db = await getDb();
  const [row] = await db
    .select({ article: articles, rubric: rubrics, issue: issues })
    .from(articles)
    .innerJoin(rubrics, eq(rubrics.id, articles.rubricId))
    .leftJoin(issues, eq(issues.id, articles.issueId))
    .where(where)
    .limit(1);
  return row ?? null;
}

export async function getArticle(slug: string, locale: Locale): Promise<ArticleFull | null> {
  const row = await loadFull(and(eq(articles.slug, slug), isLive()));
  return row && toFull(row, locale);
}

export async function listRubrics() {
  const db = await getDb();
  return db.select().from(rubrics).orderBy(asc(rubrics.sort));
}

/** Номер могут завести заранее. Читатель видит его со дня выхода, редакция – сразу. */
const issuePublished = () => lte(issues.publishedOn, localNow(new Date()).date);

export async function listIssues(upcoming = false) {
  const db = await getDb();
  return db.select().from(issues).where(upcoming ? undefined : issuePublished()).orderBy(desc(issues.publishedOn), desc(issues.totalNumber));
}

export async function getIssue(totalNumber: number) {
  const db = await getDb();
  const [issue] = await db.select().from(issues).where(and(eq(issues.totalNumber, totalNumber), issuePublished())).limit(1);
  return issue ?? null;
}

/** Адреса для карты сайта. */
export async function listArticleAddresses() {
  const db = await getDb();
  return db
    .select({ slug: articles.slug, updatedAt: articles.updatedAt })
    .from(articles)
    .where(isLive())
    .orderBy(desc(articles.publishedAt))
    .limit(10_000);
}

/* ---------- Редакция ---------- */

export const DESK_PAGE = 50;

export async function listForDesk(actor: Actor, filter: { status?: Article["status"]; query?: string; page?: number } = {}) {
  const db = await getDb();
  const query = (filter.query ?? "").trim().slice(0, 80);
  const pattern = `%${escapeLike(query)}%`;
  return db
    .select({
      id: articles.id,
      slug: articles.slug,
      title: articles.titleKk,
      status: articles.status,
      isLead: articles.isLead,
      hasRussian: isNotNull(articles.titleRu),
      publishedAt: articles.publishedAt,
      updatedAt: articles.updatedAt,
      rubric: rubrics.nameKk,
      views: articleViews.count,
    })
    .from(articles)
    .innerJoin(rubrics, eq(rubrics.id, articles.rubricId))
    .leftJoin(articleViews, eq(articleViews.slug, articles.slug))
    .where(
      and(
        filter.status ? eq(articles.status, filter.status) : undefined,
        isEditor(actor) ? undefined : eq(articles.createdBy, actor.id),
        query ? or(ilike(articles.titleKk, pattern), ilike(articles.titleRu, pattern), ilike(articles.slug, pattern), ilike(articles.author, pattern)) : undefined,
      ),
    )
    .orderBy(desc(articles.updatedAt), desc(articles.publishedAt))
    .limit(DESK_PAGE + 1)
    .offset(((filter.page ?? 1) - 1) * DESK_PAGE);
}

export async function getForDesk(actor: Actor, id: string): Promise<Article | null> {
  const db = await getDb();
  const [article] = await db.select().from(articles).where(eq(articles.id, id)).limit(1);
  if (!article) return null;
  assertCan(isEditor(actor) || article.createdBy === actor.id);
  return article;
}

/** Статья такой, какой её увидит читатель, но ещё до публикации. */
export async function getPreview(actor: Actor, id: string, locale: Locale): Promise<ArticleFull | null> {
  const article = await getForDesk(actor, id);
  const row = article && (await loadFull(eq(articles.id, article.id)));
  return row ? toFull(row, locale) : null;
}

export class SlugTakenError extends Error {}
/** Пока один человек правил статью, её сохранил другой. */
export class StaleError extends Error {}

const isVisible = (article: Pick<Article, "status" | "publishedAt">) =>
  article.status === "published" && article.publishedAt !== null && article.publishedAt <= new Date();

/**
 * Дата выхода из формы. Пустое поле значит «сразу»: черновик останется без даты и получит её при публикации,
 * отложенная статья выйдет сейчас, а у той, что уже на сайте, дата не изменится.
 */
function momentFor(chosen: Date | null, current?: Article): Date | null {
  const old = current?.publishedAt ?? null;
  // В форме нет секунд: если минуту не меняли, оставляем прежнее точное время.
  if (chosen) return old && Math.floor(old.getTime() / 60_000) === Math.floor(chosen.getTime() / 60_000) ? old : chosen;
  if (current?.status !== "published") return null;
  return isVisible(current) ? old : new Date();
}

/** seen – версия, которую открыл редактор: чужую правку молча не затираем. */
export async function saveArticle(actor: Actor, id: string | null, input: ArticleInput, seen?: number): Promise<string> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [current] = id
      ? await tx.select().from(articles).where(eq(articles.id, id)).for("update").limit(1)
      : [];
    if (id) assertCan(Boolean(current) && canEditArticle(actor, current as Article));
    if (current && seen !== undefined && current.updatedAt.getTime() !== seen) throw new StaleError();

    const [taken] = await tx
      .select({ id: articles.id })
      .from(articles)
      .where(and(eq(articles.slug, input.slug), id ? ne(articles.id, id) : undefined))
      .limit(1);
    if (taken) throw new SlugTakenError();

    // Место на главной и время выхода назначает только редактор, у автора эти поля не меняются.
    const { isLead, isPinned, publishAt, ...fields } = input;
    const lead = isEditor(actor) ? isLead : (current?.isLead ?? false);
    const pinned = isEditor(actor) ? isPinned : (current?.isPinned ?? false);
    const publishedAt = isEditor(actor) ? momentFor(publishAt, current) : (current?.publishedAt ?? null);

    const values = { ...fields, isLead: lead, isPinned: pinned, publishedAt, updatedBy: actor.id, updatedAt: new Date() };
    const [saved] = id
      ? await tx.update(articles).set(values).where(eq(articles.id, id)).returning()
      : await tx
          .insert(articles)
          .values({ ...values, createdBy: actor.id })
          .returning();
    if (!saved) throw new Error("Мақала сақталмады.");

    // Черновик и статья на завтра место главной темы заранее не отнимают.
    if (saved.isLead && isVisible(saved)) await tx.update(articles).set({ isLead: false }).where(and(eq(articles.isLead, true), ne(articles.id, saved.id)));
    if (current && current.slug !== saved.slug) await tx.update(articleViews).set({ slug: saved.slug }).where(eq(articleViews.slug, current.slug));

    await tx.insert(auditLog).values({
      userId: actor.id,
      action: id ? "update" : "create",
      entity: "article",
      entityId: saved.id,
      meta: { slug: input.slug, title: input.titleKk },
    });
    return saved.id;
  });
}

/** Материалы не удаляются: снятая с сайта статья уходит в архив и её можно вернуть. */
export async function setArticleStatus(
  actor: Actor,
  id: string,
  status: Article["status"],
): Promise<void> {
  assertCan(canPublish(actor));
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(articles).where(eq(articles.id, id)).for("update").limit(1);
    assertCan(Boolean(current));
    const [saved] = await tx
      .update(articles)
      .set({
        status,
        publishedAt: status === "published" ? (current?.publishedAt ?? new Date()) : current?.publishedAt,
        isLead: status === "archived" ? false : current?.isLead,
        updatedBy: actor.id,
        updatedAt: new Date(),
      })
      .where(eq(articles.id, id))
      .returning();
    if (saved?.isLead && isVisible(saved)) await tx.update(articles).set({ isLead: false }).where(and(eq(articles.isLead, true), ne(articles.id, id)));
    await tx.insert(auditLog).values({
      userId: actor.id,
      action: `status:${status}`,
      entity: "article",
      entityId: id,
      meta: { from: current?.status, title: current?.titleKk },
    });
  });
}
