"use client";

import { pageFrom } from "@/components/news/Pager";
import { SEARCH_PAGE, SearchView } from "@/components/news/SearchView";
import type { PostCard } from "@/lib/post-card";
import type { Locale } from "@/lib/time";
import { matches } from "./Feed";
import { useNow, useQuery } from "./hooks";
import type { SearchRow } from "./search-index";

export function SearchDemo({ articles, samples, locale }: { articles: SearchRow[]; samples: PostCard[]; locale: Locale }) {
  const params = useQuery();
  const now = useNow();
  const query = (params?.get("q") ?? "").trim().slice(0, 80);
  const page = pageFrom(params?.get("bet") ?? undefined);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const found = words.length ? articles.filter((row) => words.every((word) => row.words.includes(word))) : [];
  return (
    <SearchView
      query={query}
      page={page}
      total={found.length}
      articles={found.slice((page - 1) * SEARCH_PAGE, page * SEARCH_PAGE).map((row) => row.card)}
      posts={query && page === 1 ? samples.filter((post) => matches(post, query)).slice(0, 4) : []}
      locale={locale}
      now={now}
    />
  );
}
