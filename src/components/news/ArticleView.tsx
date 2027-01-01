import type { ReactNode } from "react";
import Link from "@/components/Link";
import { getDictionary } from "@/i18n/dictionary";
import { readingMinutes } from "@/lib/richtext";
import { dayOf, formatDay, type Locale } from "@/lib/time";
import type { ArticleFull } from "@/server/articles";
import { Gallery } from "./Gallery";
import { Prose } from "./Prose";

/** Сама статья: одинаково выглядит на сайте и в предпросмотре редакции. */
export function ArticleView({ article, locale, insert, footer }: { article: ArticleFull; locale: Locale; insert?: ReactNode; footer?: ReactNode }) {
  const d = getDictionary(locale);
  return (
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
        {article.lead && <p className="mt-4 font-serif text-[1.375rem] leading-normal text-soft">{article.lead}</p>}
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
              <time dateTime={article.publishedAt.toISOString()}>{formatDay(dayOf(article.publishedAt), locale, true)}</time>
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
        <Prose body={article.body} labels={d.gallery} insert={insert} />
        {footer}
      </div>
    </article>
  );
}
