import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Folio } from "@/components/news/Folio";
import { Pager, pageFrom } from "@/components/news/Pager";
import { StoryFeed } from "@/components/news/Story";
import { PostGrid } from "@/components/posts/PostCard";
import { getDictionary } from "@/i18n/dictionary";
import { getPostText } from "@/i18n/posts";
import { isLocale } from "@/lib/time";
import { countArticles, listArticles } from "@/server/articles";
import { listLivePosts } from "@/server/posts/posts";

const PAGE = 20;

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
  const t = getPostText(locale);
  const { q, bet } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim().slice(0, 80) ?? "";
  const page = pageFrom(bet);
  const [articles, total, posts] = query
    ? await Promise.all([
        listArticles(locale, { query, limit: PAGE, offset: (page - 1) * PAGE }),
        countArticles({ query }),
        // Человек может искать и объявление: показываем их на первой странице под статьями.
        page === 1 ? listLivePosts({ query, limit: 4 }) : [],
      ])
    : [[], 0, []];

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
        {query && total === 0 && posts.length === 0 && <p className="text-lg">{d.searchEmpty}</p>}
        {total > 0 && (
          <>
            <p className="mb-6 text-soft">{d.found(total)}</p>
            <StoryFeed articles={articles} locale={locale} showRubric />
          </>
        )}
        <Pager page={page} hasNext={page * PAGE < total} path={`/${locale}/izdeu`} query={{ q: query }} labels={d.pager} />
      </div>
      {posts.length > 0 && (
        <section className="mt-14">
          <Folio title={t.feedTitle} aside={<Link href={`/${locale}/jazbalar?q=${encodeURIComponent(query)}`} className="underline-offset-4 hover:underline">{d.all}</Link>} />
          <div className="mt-6"><PostGrid posts={posts} locale={locale} now={new Date()} /></div>
        </section>
      )}
    </>
  );
}
