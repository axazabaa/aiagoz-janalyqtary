import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { AdSlot } from "@/components/news/AdSlot";
import { Folio } from "@/components/news/Folio";
import { Gallery } from "@/components/news/Gallery";
import { Prose } from "@/components/news/Prose";
import { StoryCard } from "@/components/news/Story";
import { CountView, ShareBar } from "@/components/posts/bits";
import { getDictionary } from "@/i18n/dictionary";
import { readingMinutes } from "@/lib/richtext";
import { dayOf, formatDay, isLocale } from "@/lib/time";
import { getArticle, listArticles } from "@/server/articles";

type Props = { params: Promise<{ locale: string; slug: string }> };

const load = cache(getArticle);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const article = await load(slug, locale);
  if (!article) return {};
  return {
    title: article.title,
    description: article.lead,
    openGraph: {
      type: "article",
      title: article.title,
      description: article.lead,
      publishedTime: article.publishedAt.toISOString(),
    },
  };
}

export default async function ArticlePage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const article = await load(slug, locale);
  if (!article) notFound();
  const d = getDictionary(locale);

  const sameRubric = await listArticles(locale, { rubric: article.rubric.slug, limit: 4 });
  const latest = await listArticles(locale, { limit: 12 });
  const related = [...sameRubric, ...latest]
    .filter((item, i, all) => item.slug !== slug && item.cover && all.findIndex((x) => x.slug === item.slug) === i)
    .slice(0, 3);
  const day = dayOf(article.publishedAt);

  return (
    <>
      <CountView article={slug} />
      <article lang={article.untranslated ? "kk" : undefined}>
        <header className="mx-auto max-w-[52rem]">
          <p>
            <Link
              href={`/${locale}/janalyq/${article.rubric.slug}`}
              className="font-serif text-[1.5rem] font-bold text-al italic hover:underline"
            >
              {article.rubric.name}
            </Link>
          </p>
          <h1 className="head mt-2 text-[clamp(2.125rem,1.3rem+3.6vw,3.75rem)] leading-none">{article.title}</h1>
          <p className="mt-4 font-serif text-[1.375rem] leading-normal text-soft">{article.lead}</p>
          <dl className="mt-6 flex flex-wrap gap-x-7 gap-y-1.5 border-t-2 border-ink pt-3 text-[0.9375rem]">
            {article.author && (
              <div className="flex gap-1.5">
                <dt className="text-soft">{d.author}:</dt>
                <dd className="font-bold">{article.author}</dd>
              </div>
            )}
            {article.source && (
              <div className="flex gap-1.5">
                <dt className="text-soft">{d.source}:</dt>
                <dd className="font-bold">
                  {article.sourceUrl ? (
                    <a href={article.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-kok underline underline-offset-4 hover:text-al">{article.source}</a>
                  ) : (
                    article.source
                  )}
                </dd>
              </div>
            )}
            <div>
              <dt className="sr-only">{d.date}</dt>
              <dd>
                <time dateTime={article.publishedAt.toISOString()}>{formatDay(day, locale, true)}</time>
              </dd>
            </div>
            {article.issue && (
              <div>
                <dt className="sr-only">{d.issue}</dt>
                <dd>
                  <Link href={`/${locale}/nomir/${article.issue.totalNumber}`} className="font-bold text-kok underline underline-offset-4 hover:text-al">
                    № {article.issue.number} ({article.issue.totalNumber})
                  </Link>
                </dd>
              </div>
            )}
            <div>
              <dt className="sr-only">{d.readingTime}</dt>
              <dd className="text-soft">{d.minutes(readingMinutes(article.body))}</dd>
            </div>
          </dl>
        </header>

        {article.untranslated && (
          <p lang={locale} className="mx-auto mt-6 max-w-[52rem] bg-aspan px-5 py-3">{d.untranslated}</p>
        )}

        {article.cover && (
          <div className="mx-auto mt-7 max-w-[52rem]">
            <Gallery photos={[{ path: article.cover, caption: article.caption }]} labels={d.gallery} />
          </div>
        )}

        <div className="mx-auto mt-8 max-w-[43rem]">
          <Prose body={article.body} labels={d.gallery} insert={<AdSlot slot="article" locale={locale} className="my-9" />} />
          <div className="mt-10 border-t-2 border-ink pt-5"><ShareBar title={article.title} locale={locale} /></div>
        </div>
      </article>

      {related.length > 0 && (
        <section className="mt-16">
          <Folio title={d.readAlso} />
          <div className="mt-6 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <StoryCard key={item.slug} article={item} locale={locale} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
