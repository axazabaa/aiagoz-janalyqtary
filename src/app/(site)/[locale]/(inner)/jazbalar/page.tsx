import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageFrom } from "@/components/news/Pager";
import { FeedView } from "@/components/posts/FeedView";
import { FeedDemo } from "@/demo/Feed";
import { getPostText } from "@/i18n/posts";
import { DEMO } from "@/lib/demo";
import { findPostRubric } from "@/lib/post-rubrics";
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
  if (DEMO) return <FeedDemo samples={await listLivePosts({ limit: 100 })} locale={locale} />;
  const query = await searchParams;
  const rubric = findPostRubric(String(query.aidar ?? ""))?.slug;
  const q = String(query.q ?? "").trim().slice(0, 60);
  const page = pageFrom(query.bet);
  const posts = await listLivePosts({ rubric, query: q, limit: PAGE + 1, offset: (page - 1) * PAGE });
  return <FeedView posts={posts.slice(0, PAGE)} hasNext={posts.length > PAGE} rubric={rubric} q={q} page={page} locale={locale} now={new Date()} />;
}
