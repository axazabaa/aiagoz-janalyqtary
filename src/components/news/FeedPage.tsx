import { getDictionary } from "@/i18n/dictionary";
import type { Locale } from "@/lib/time";
import { type ListFilter, listArticles } from "@/server/articles";
import { Pager } from "./Pager";
import { StoryFeed } from "./Story";

const PAGE_SIZE = 12;

export async function FeedPage({ locale, filter, page, path, showRubric }: { locale: Locale; filter: ListFilter; page: number; path: string; showRubric?: boolean }) {
  const d = getDictionary(locale);
  const articles = await listArticles(locale, { ...filter, limit: PAGE_SIZE + 1, offset: (page - 1) * PAGE_SIZE });
  return (
    <div className="mt-8 max-w-[56rem]">
      {articles.length ? <StoryFeed articles={articles.slice(0, PAGE_SIZE)} locale={locale} showRubric={showRubric} /> : <p className="text-lg">{d.empty}</p>}
      <Pager page={page} hasNext={articles.length > PAGE_SIZE} path={path} labels={d.pager} />
    </div>
  );
}
