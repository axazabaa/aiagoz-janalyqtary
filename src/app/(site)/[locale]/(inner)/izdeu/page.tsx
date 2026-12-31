import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Folio } from "@/components/news/Folio";
import { StoryFeed } from "@/components/news/Story";
import { getDictionary } from "@/i18n/dictionary";
import { isLocale } from "@/lib/time";
import { listArticles } from "@/server/articles";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: getDictionary(locale).search, robots: { index: false } } : {};
}

export default async function SearchPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const d = getDictionary(locale);
  const raw = (await searchParams).q;
  const query = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 80) ?? "";
  const articles = query ? await listArticles(locale, { query, limit: 40 }) : [];

  return (
    <>
      <Folio as="h1" title={d.search} />
      <form role="search" className="mt-7 flex max-w-[44rem] gap-3">
        <input
          type="search"
          name="q"
          defaultValue={query}
          maxLength={80}
          aria-label={d.search}
          placeholder={d.searchHint}
          className="field text-lg"
        />
        <button type="submit" className="button">{d.search}</button>
      </form>
      <div className="mt-7 max-w-[56rem]" aria-live="polite">
        {!query && <p className="text-lg text-soft">{d.searchPrompt}</p>}
        {query && articles.length === 0 && <p className="text-lg">{d.searchEmpty}</p>}
        {articles.length > 0 && (
          <>
            <p className="mb-6 text-soft">{d.found(articles.length)}</p>
            <StoryFeed articles={articles} locale={locale} showRubric />
          </>
        )}
      </div>
    </>
  );
}
