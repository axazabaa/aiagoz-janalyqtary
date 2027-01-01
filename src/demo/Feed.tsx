"use client";

import { pageFrom } from "@/components/news/Pager";
import { FeedView, PastView } from "@/components/posts/FeedView";
import { PostGrid } from "@/components/posts/PostCard";
import { PostView } from "@/components/posts/views";
import { type PostCard, toCard } from "@/lib/post-card";
import { isLive } from "@/lib/post-flow";
import { findPostRubric } from "@/lib/post-rubrics";
import type { Locale } from "@/lib/time";
import { useDemo, useNow, useQuery } from "./hooks";
import type { Data } from "./store";

const PAGE = 24;

/** Объявления из браузера стоят перед образцами, как и на настоящем сайте. */
function allCards(data: Data | null, samples: PostCard[], now: Date): PostCard[] {
  if (!data) return samples;
  const own = data.posts
    .filter((post) => isLive(post, now))
    .map((post) => toCard(post, data.photos.filter((photo) => photo.postId === post.id)))
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
  return [...own, ...(data.samples ? samples : [])];
}

/** Каждое слово запроса должно встретиться в заголовке, тексте или названии места. */
export const matches = (post: PostCard, query: string): boolean => {
  const text = `${post.title} ${post.text} ${post.place ?? ""}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5).every((word) => text.includes(word));
};

export function FeedDemo({ samples, locale }: { samples: PostCard[]; locale: Locale }) {
  const data = useDemo();
  const query = useQuery();
  const now = useNow();
  const cards = allCards(data, samples, now);

  const number = Number(query?.get("jazba"));
  if (number) {
    const post = cards.find((card) => card.number === number);
    if (!post) return <PastView others={cards.slice(0, 8)} locale={locale} now={now} />;
    return <PostView post={post} similar={cards.filter((card) => card.rubric === post.rubric && card !== post).slice(0, 4)} locale={locale} now={now} />;
  }

  const rubric = findPostRubric(query?.get("aidar") ?? "")?.slug;
  const q = (query?.get("q") ?? "").trim().slice(0, 60);
  const page = pageFrom(query?.get("bet") ?? undefined);
  const found = cards.filter((card) => (!rubric || card.rubric === rubric) && matches(card, q));
  return <FeedView posts={found.slice((page - 1) * PAGE, page * PAGE)} hasNext={found.length > page * PAGE} rubric={rubric} q={q} page={page} locale={locale} now={now} />;
}

/** Свежие объявления на главной. */
export function LatestDemo({ samples, locale }: { samples: PostCard[]; locale: Locale }) {
  const data = useDemo();
  const now = useNow();
  return <PostGrid posts={allCards(data, samples, now).slice(0, 8)} locale={locale} now={now} />;
}
