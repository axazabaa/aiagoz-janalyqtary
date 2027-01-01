import type { Locale } from "@/lib/time";
import { type ArticleCard, getArticle, listArticles } from "@/server/articles";

/** words – все слова статьи на двух языках по одному разу: так указатель вдвое короче самих текстов. */
export type SearchRow = { card: ArticleCard; words: string };

export async function searchIndex(locale: Locale): Promise<SearchRow[]> {
  const cards = await listArticles(locale, { limit: 500 });
  return Promise.all(
    cards.map(async (card) => {
      const both = await Promise.all([getArticle(card.slug, "kk"), getArticle(card.slug, "ru")]);
      const text = both.map((article) => (article ? `${article.title} ${article.lead} ${article.body.replace(/!\[[^\]]*\]\([^)]*\)/g, " ")}` : "")).join(" ");
      return { card, words: [...new Set(text.toLowerCase().match(/[\p{L}\p{N}-]+/gu) ?? [])].join(" ") };
    }),
  );
}
