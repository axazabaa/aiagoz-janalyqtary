import Link from "next/link";
import { getDictionary } from "@/i18n/dictionary";
import type { Locale } from "@/lib/time";
import { type ListFilter, listArticles } from "@/server/articles";
import { StoryFeed } from "./Story";

const PAGE_SIZE = 12;
const MAX_PAGES = 8;

export const pageFrom = (value: string | string[] | undefined): number => {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, MAX_PAGES) : 1;
};

/** «Показать ещё» удлиняет ту же ленту и работает без JavaScript. */
export async function FeedPage({ locale, filter, page, path, showRubric }: { locale: Locale; filter: ListFilter; page: number; path: string; showRubric?: boolean }) {
  const d = getDictionary(locale);
  const visible = page * PAGE_SIZE;
  const articles = await listArticles(locale, { ...filter, limit: visible + 1 });
  if (articles.length === 0) return <p className="mt-8 text-lg">{d.empty}</p>;
  return (
    <div className="mt-8 max-w-[56rem]">
      <StoryFeed articles={articles.slice(0, visible)} locale={locale} showRubric={showRubric} />
      {articles.length > visible && page < MAX_PAGES && (
        <Link href={`${path}?bet=${page + 1}`} scroll={false} className="button button-quiet mt-4">
          {d.more}
        </Link>
      )}
    </div>
  );
}
