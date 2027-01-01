import Link from "@/components/Link";
import { PostGrid } from "@/components/posts/PostCard";
import { getDictionary } from "@/i18n/dictionary";
import { getPostText } from "@/i18n/posts";
import type { PostCard } from "@/lib/post-card";
import type { Locale } from "@/lib/time";
import type { ArticleCard } from "@/server/articles";
import { Folio } from "./Folio";
import { Pager } from "./Pager";
import { StoryFeed } from "./Story";

export const SEARCH_PAGE = 20;

type Props = { query: string; page: number; total: number; articles: ArticleCard[]; posts: PostCard[]; locale: Locale; now: Date };

/** Поиск по статьям. Объявления, которые подходят под запрос, стоят ниже. */
export function SearchView({ query, page, total, articles, posts, locale, now }: Props) {
  const d = getDictionary(locale);
  const t = getPostText(locale);
  return (
    <>
      <Folio as="h1" title={d.search} />
      <form role="search" className="mt-7 flex max-w-[44rem] gap-3">
        <input
          key={query}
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
        <Pager page={page} hasNext={page * SEARCH_PAGE < total} path={`/${locale}/izdeu`} query={{ q: query }} labels={d.pager} />
      </div>
      {posts.length > 0 && (
        <section className="mt-14">
          <Folio title={t.feedTitle} aside={<Link href={`/${locale}/jazbalar?q=${encodeURIComponent(query)}`} className="underline-offset-4 hover:underline">{d.all}</Link>} />
          <div className="mt-6"><PostGrid posts={posts} locale={locale} now={now} /></div>
        </section>
      )}
    </>
  );
}
