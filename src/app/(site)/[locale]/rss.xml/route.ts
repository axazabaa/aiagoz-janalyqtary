import { getDictionary } from "@/i18n/dictionary";
import { isLocale } from "@/lib/time";
import { listArticles } from "@/server/articles";
import { siteUrl } from "@/server/site";

export const dynamic = "force-dynamic";

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
const xml = (value: string) => value.replace(/[&<>"']/g, (char) => ENTITIES[char] ?? char);

/** Лента свежих статей для читалок, Telegram-ботов и агрегаторов новостей. */
export async function GET(_request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) return new Response("Not found", { status: 404 });
  const d = getDictionary(locale);
  const base = siteUrl();
  const articles = await listArticles(locale, { limit: 30 });
  const items = articles.map((article) => {
    const link = `${base}/${locale}/maqala/${article.slug}`;
    return [
      "<item>",
      `<title>${xml(article.title)}</title>`,
      `<link>${xml(link)}</link>`,
      `<guid isPermaLink="true">${xml(link)}</guid>`,
      `<description>${xml(article.lead)}</description>`,
      `<category>${xml(article.rubric.name)}</category>`,
      `<pubDate>${article.publishedAt.toUTCString()}</pubDate>`,
      article.cover ? `<enclosure url="${xml(`${base}/og/maqala/${article.slug}`)}" type="image/jpeg" length="0"/>` : "",
      "</item>",
    ].join("");
  });
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${xml(d.siteName)}</title><link>${xml(`${base}/${locale}`)}</link><atom:link href="${xml(`${base}/${locale}/rss.xml`)}" rel="self" type="application/rss+xml"/><description>${xml(d.description)}</description><language>${locale}</language>${items.join("")}</channel></rss>`;
  return new Response(body, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
