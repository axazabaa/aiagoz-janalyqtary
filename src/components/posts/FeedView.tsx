import Link from "@/components/Link";
import { Pager } from "@/components/news/Pager";
import { getDictionary } from "@/i18n/dictionary";
import { getPostText } from "@/i18n/posts";
import type { PostCard } from "@/lib/post-card";
import { POST_RUBRICS } from "@/lib/post-rubrics";
import type { Locale } from "@/lib/time";
import { PostGrid } from "./PostCard";

type Props = { posts: PostCard[]; hasNext: boolean; rubric?: string; q: string; page: number; locale: Locale; now: Date };

/** Лента объявлений: рубрики, поиск и карточки. */
export function FeedView({ posts, hasNext, rubric, q, page, locale, now }: Props) {
  const t = getPostText(locale);
  const base = `/${locale}/jazbalar`;
  const link = (values: Record<string, string | undefined>) => {
    const search = new URLSearchParams(Object.entries(values).filter((entry): entry is [string, string] => Boolean(entry[1])));
    return search.size ? `${base}?${search}` : base;
  };
  const chip = "flex min-h-11 items-center rounded-full px-4 font-semibold ring-1 ring-line ring-inset hover:bg-aspan aria-[current=page]:bg-kok aria-[current=page]:text-white";

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1 className="head text-[clamp(2.125rem,1.4rem+3vw,3.25rem)]">{t.feedTitle}</h1>
          <p className="mt-2 max-w-[56ch] text-lg text-soft">{t.feedLead}</p>
        </div>
        <Link href={`/${locale}/jazba-beru${rubric ? `?aidar=${rubric}` : ""}`} className="button text-lg">{t.submit}</Link>
      </div>
      <nav aria-label={t.rubric} className="mt-7 flex flex-wrap gap-2">
        <Link href={link({ q })} aria-current={rubric ? undefined : "page"} className={chip}>{t.all}</Link>
        {POST_RUBRICS.map((item) => (
          <Link key={item.slug} href={link({ aidar: item.slug, q })} aria-current={rubric === item.slug ? "page" : undefined} className={chip}>{item[locale]}</Link>
        ))}
      </nav>
      <form role="search" className="mt-4 flex max-w-xl gap-2.5">
        {rubric && <input type="hidden" name="aidar" value={rubric} />}
        <input key={q} type="search" name="q" defaultValue={q} aria-label={t.search} placeholder={t.search} maxLength={60} className="field" />
        <button type="submit" className="button button-quiet">{t.find}</button>
      </form>
      <div className="mt-8">
        {posts.length ? <PostGrid posts={posts} locale={locale} now={now} /> : <p className="text-lg">{q ? t.searchEmpty(q) : t.empty}</p>}
        <Pager page={page} hasNext={hasNext} path={base} query={{ aidar: rubric, q }} labels={getDictionary(locale).pager} />
      </div>
    </>
  );
}

/** Ссылку на объявление часто пересылают. Когда срок вышел, говорим об этом и предлагаем похожие. */
export function PastView({ others, locale, now }: { others: PostCard[]; locale: Locale; now: Date }) {
  const t = getPostText(locale);
  return (
    <>
      <h1 className="head text-[clamp(2rem,1.3rem+2.8vw,3.125rem)]">{t.pastTitle}</h1>
      <p className="mt-3 max-w-[56ch] text-lg text-soft">{t.pastText}</p>
      <p className="mt-5"><Link href={`/${locale}/jazbalar`} className="button">{t.back}</Link></p>
      {others.length > 0 && <div className="mt-10"><PostGrid posts={others} locale={locale} now={now} /></div>}
    </>
  );
}
