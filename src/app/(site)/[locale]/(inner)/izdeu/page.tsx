import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageFrom } from "@/components/news/Pager";
import { SEARCH_PAGE, SearchView } from "@/components/news/SearchView";
import { searchIndex } from "@/demo/search-index";
import { SearchDemo } from "@/demo/Search";
import { getDictionary } from "@/i18n/dictionary";
import { DEMO } from "@/lib/demo";
import { isLocale } from "@/lib/time";
import { countArticles, listArticles } from "@/server/articles";
import { listLivePosts } from "@/server/posts/posts";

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
  if (DEMO) return <SearchDemo articles={await searchIndex(locale)} samples={await listLivePosts({ limit: 100 })} locale={locale} />;
  const { q, bet } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim().slice(0, 80) ?? "";
  const page = pageFrom(bet);
  const [articles, total, posts] = query
    ? await Promise.all([
        listArticles(locale, { query, limit: SEARCH_PAGE, offset: (page - 1) * SEARCH_PAGE }),
        countArticles({ query }),
        // Человек может искать и объявление: показываем их на первой странице под статьями.
        page === 1 ? listLivePosts({ query, limit: 4 }) : [],
      ])
    : [[], 0, []];
  return <SearchView query={query} page={page} total={total} articles={articles} posts={posts} locale={locale} now={new Date()} />;
}
