import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pager, pageFrom } from "@/components/news/Pager";
import { PostGrid } from "@/components/posts/PostCard";
import { getDictionary } from "@/i18n/dictionary";
import { getPostText } from "@/i18n/posts";
import { findPostRubric, POST_RUBRICS } from "@/lib/post-rubrics";
import { isLocale } from "@/lib/time";
import { pageMeta } from "@/server/meta";
import { listLivePosts } from "@/server/posts/posts";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const PAGE = 24;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getPostText(locale);
  return pageMeta(locale, "/jazbalar", { title: t.feedTitle, description: t.feedLead });
}

export default async function PostsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getPostText(locale);
  const query = await searchParams;
  const rubric = findPostRubric(String(query.aidar ?? ""))?.slug;
  const q = String(query.q ?? "").trim().slice(0, 60);
  const page = pageFrom(query.bet);
  const posts = await listLivePosts({ rubric, query: q, limit: PAGE + 1, offset: (page - 1) * PAGE });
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
        <input type="search" name="q" defaultValue={q} aria-label={t.search} placeholder={t.search} maxLength={60} className="field" />
        <button type="submit" className="button button-quiet">{t.find}</button>
      </form>
      <div className="mt-8">
        {posts.length ? <PostGrid posts={posts.slice(0, PAGE)} locale={locale} now={new Date()} /> : <p className="text-lg">{q ? t.searchEmpty(q) : t.empty}</p>}
        <Pager page={page} hasNext={posts.length > PAGE} path={base} query={{ aidar: rubric, q }} labels={getDictionary(locale).pager} />
      </div>
    </>
  );
}
