import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PastView } from "@/components/posts/FeedView";
import { PostView } from "@/components/posts/views";
import { getPostText } from "@/i18n/posts";
import type { PostRubricSlug } from "@/lib/post-rubrics";
import { isLocale } from "@/lib/time";
import { pageMeta } from "@/server/meta";
import { findPastPost, getLivePost, listLivePosts } from "@/server/posts/posts";

type Props = { params: Promise<{ locale: string; number: string }> };

const isNumber = (value: string) => /^\d{1,9}$/.test(value);
const load = cache(async (number: string) => (isNumber(number) ? getLivePost(Number(number)) : null));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, number } = await params;
  if (!isLocale(locale)) return {};
  const post = await load(number);
  if (!post) return { title: getPostText(locale).pastTitle, robots: { index: false } };
  return pageMeta(locale, `/jazbalar/${number}`, {
    title: post.title,
    description: post.text.replace(/\s+/g, " ").slice(0, 150),
    image: post.photos.length ? `/og/jazba/${number}` : undefined,
    // Образцы выдуманы, поисковикам они ни к чему.
    hidden: post.isSample,
  });
}

export default async function PostPage({ params }: Props) {
  const { locale, number } = await params;
  if (!isLocale(locale)) notFound();
  const post = await load(number);
  if (!post) {
    const past = isNumber(number) ? await findPastPost(Number(number)) : null;
    if (!past) notFound();
    return <PastView others={await listLivePosts({ rubric: past.rubric, limit: 8 })} locale={locale} now={new Date()} />;
  }
  const similar = (await listLivePosts({ rubric: post.rubric as PostRubricSlug, limit: 5 })).filter((item) => item.number !== post.number).slice(0, 4);
  return <PostView post={post} similar={similar} locale={locale} now={new Date()} />;
}
