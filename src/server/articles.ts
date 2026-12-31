import { and, asc, desc, eq, ilike, isNotNull, lte, ne, or, type SQL } from "drizzle-orm";
import type { Locale } from "@/lib/time";
import { type Actor, assertCan, canEditArticle, canPublish, isEditor } from "./auth/permissions";
import { getDb } from "./db/client";
import { type Article, articles, auditLog, issues, rubrics } from "./db/schema";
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
  rubric: { slug: string; name: string; masthead: string };
  issueNumber: number | null;
};

export type ArticleFull = ArticleCard & {
  id: string;
  body: string;
  author: string | null;
  source: string | null;
  sourceUrl: string | null;
  caption: string | null;
  issue: { number: number; totalNumber: number; publishedOn: string } | null;
  /** Перевода ещё нет, показан казахский текст. */
  untranslated: boolean;
};

type Row = {
  article: Article;
  rubric: typeof rubrics.$inferSelect;
  issue: typeof issues.$inferSelect | null;
};

const selection = { article: articles, rubric: rubrics, issue: issues };

/** Опубликованные материалы, время которых уже наступило (можно ставить публикацию на завтра). */
const isLive = () => and(eq(articles.status, "published"), lte(articles.publishedAt, new Date()));

function toCard({ article, rubric, issue }: Row, locale: Locale): ArticleCard {
  const ru = locale === "ru" && Boolean(article.titleRu);
  return {
    slug: article.slug,
    title: ru ? (article.titleRu ?? article.titleKk) : article.titleKk,
    lead: ru ? (article.leadRu ?? "") : article.leadKk,
    cover: article.cover,
    coverFocus: article.coverFocus,
    isLead: article.isLead,
    isPinned: article.isPinned,
    publishedAt: article.publishedAt ?? article.createdAt,
    rubric: {
      slug: rubric.slug,
      name: locale === "ru" ? rubric.nameRu : rubric.nameKk,
      masthead: rubric.masthead,
    },
    issueNumber: issue?.number ?? null,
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

export async function listArticles(locale: Locale, filter: ListFilter = {}): Promise<ArticleCard[]> {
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

  const db = await getDb();
  const rows = await db
    .select(selection)
    .from(articles)
    .innerJoin(rubrics, eq(rubrics.id, articles.rubricId))
    .leftJoin(issues, eq(issues.id, articles.issueId))
    .where(and(...where))
    .orderBy(desc(articles.publishedAt), asc(articles.slug))
    .limit(Math.min(filter.limit ?? 24, 100))
    .offset(filter.offset ?? 0);
  return rows.map((row) => toCard(row, locale));
}

function toFull(row: Row, locale: Locale): ArticleFull {
  const { article, issue } = row;
  const ru = locale === "ru" && Boolean(article.titleRu);
  return {
    ...toCard(row, locale),
    id: article.id,
    body: ru ? (article.bodyRu ?? "") : article.bodyKk,
    author: article.author,
    source: article.source,
    sourceUrl: article.sourceUrl,
    caption: ru ? article.captionRu : article.captionKk,
    issue: issue && {
      number: issue.number,
      totalNumber: issue.totalNumber,
      publishedOn: issue.publishedOn,
    },
    untranslated: locale === "ru" && !article.titleRu,
  };
}

export async function getArticle(slug: string, locale: Locale): Promise<ArticleFull | null> {
  const db = await getDb();
  const [row] = await db
    .select(selection)
    .from(articles)
    .innerJoin(rubrics, eq(rubrics.id, articles.rubricId))
    .leftJoin(issues, eq(issues.id, articles.issueId))
    .where(and(eq(articles.slug, slug), isLive()))
    .limit(1);
  return row ? toFull(row, locale) : null;
}

export async function listRubrics() {
  const db = await getDb();
  return db.select().from(rubrics).orderBy(asc(rubrics.sort));
}

export async function listIssues() {
  const db = await getDb();
  return db.select().from(issues).orderBy(desc(issues.publishedOn));
}

export async function getIssue(totalNumber: number) {
  const db = await getDb();
  const [issue] = await db.select().from(issues).where(eq(issues.totalNumber, totalNumber)).limit(1);
  return issue ?? null;
}

/* ---------- Редакция ---------- */

export async function listForDesk(actor: Actor, status?: Article["status"]) {
  const db = await getDb();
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
    })
    .from(articles)
    .innerJoin(rubrics, eq(rubrics.id, articles.rubricId))
    .where(
      and(
        status ? eq(articles.status, status) : undefined,
        isEditor(actor) ? undefined : eq(articles.createdBy, actor.id),
      ),
    )
    .orderBy(desc(articles.updatedAt), desc(articles.publishedAt))
    .limit(200);
}

export async function getForDesk(actor: Actor, id: string): Promise<Article | null> {
  const db = await getDb();
  const [article] = await db.select().from(articles).where(eq(articles.id, id)).limit(1);
  if (!article) return null;
  assertCan(isEditor(actor) || article.createdBy === actor.id);
  return article;
}

export class SlugTakenError extends Error {}

export async function saveArticle(actor: Actor, id: string | null, input: ArticleInput): Promise<string> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [current] = id
      ? await tx.select().from(articles).where(eq(articles.id, id)).limit(1)
      : [];
    if (id) assertCan(Boolean(current) && canEditArticle(actor, current as Article));

    const [taken] = await tx
      .select({ id: articles.id })
      .from(articles)
      .where(and(eq(articles.slug, input.slug), id ? ne(articles.id, id) : undefined))
      .limit(1);
    if (taken) throw new SlugTakenError();

    // «Главная тема» доступна только редактору, у автора поле не меняется.
    const { isLead, isPinned, ...fields } = input;
    const lead = isEditor(actor) ? isLead : (current?.isLead ?? false);
    const pinned = isEditor(actor) ? isPinned : (current?.isPinned ?? false);
    if (lead) {
      await tx
        .update(articles)
        .set({ isLead: false })
        .where(and(eq(articles.isLead, true), id ? ne(articles.id, id) : undefined));
    }

    const values = { ...fields, isLead: lead, isPinned: pinned, updatedBy: actor.id, updatedAt: new Date() };
    const [saved] = id
      ? await tx.update(articles).set(values).where(eq(articles.id, id)).returning({ id: articles.id })
      : await tx
          .insert(articles)
          .values({ ...values, createdBy: actor.id })
          .returning({ id: articles.id });
    if (!saved) throw new Error("Мақала сақталмады.");

    await tx.insert(auditLog).values({
      userId: actor.id,
      action: id ? "update" : "create",
      entity: "article",
      entityId: saved.id,
      meta: { slug: input.slug },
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
    const [current] = await tx.select().from(articles).where(eq(articles.id, id)).limit(1);
    assertCan(Boolean(current));
    await tx
      .update(articles)
      .set({
        status,
        publishedAt: status === "published" ? (current?.publishedAt ?? new Date()) : current?.publishedAt,
        isLead: status === "published" ? current?.isLead : false,
        updatedBy: actor.id,
        updatedAt: new Date(),
      })
      .where(eq(articles.id, id));
    await tx.insert(auditLog).values({
      userId: actor.id,
      action: `status:${status}`,
      entity: "article",
      entityId: id,
      meta: { from: current?.status },
    });
  });
}
