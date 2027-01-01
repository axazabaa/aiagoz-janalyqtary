import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { JsonLd } from "@/components/JsonLd";
import { AdSlot } from "@/components/news/AdSlot";
import { ArticleView } from "@/components/news/ArticleView";
import { Folio } from "@/components/news/Folio";
import { StoryCard } from "@/components/news/Story";
import { CountView, ShareBar } from "@/components/posts/bits";
import { getDictionary } from "@/i18n/dictionary";
import { isLocale } from "@/lib/time";
import { getArticle, listArticles } from "@/server/articles";
import { pageMeta } from "@/server/meta";
import { siteUrl } from "@/server/site";

type Props = { params: Promise<{ locale: string; slug: string }> };

const load = cache(getArticle);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const article = await load(slug, locale);
  if (!article) return {};
  return pageMeta(locale, `/maqala/${slug}`, {
    title: article.title,
    description: article.lead,
    image: article.cover ? `/og/maqala/${slug}` : undefined,
    article: { publishedAt: article.publishedAt, updatedAt: article.updatedAt, rubric: article.rubric.name },
  });
}

export default async function ArticlePage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const article = await load(slug, locale);
  if (!article) notFound();
  const d = getDictionary(locale);

  const [sameRubric, latest] = await Promise.all([
    listArticles(locale, { rubric: article.rubric.slug, limit: 4 }),
    listArticles(locale, { limit: 12 }),
  ]);
  const related = [...sameRubric, ...latest]
    .filter((item, i, all) => item.slug !== slug && item.cover && all.findIndex((x) => x.slug === item.slug) === i)
    .slice(0, 3);
  const base = siteUrl();

  return (
    <>
      <CountView article={slug} />
      <JsonLd
        data={{
          "@type": "NewsArticle",
          headline: article.title,
          description: article.lead,
          inLanguage: article.untranslated ? "kk" : locale,
          datePublished: article.publishedAt.toISOString(),
          dateModified: article.updatedAt.toISOString(),
          articleSection: article.rubric.name,
          mainEntityOfPage: `${base}/${locale}/maqala/${slug}`,
          image: [`${base}${article.cover ? `/og/maqala/${slug}` : "/brand/og.jpg"}`],
          author: article.author ? { "@type": "Person", name: article.author } : { "@type": "Organization", name: d.siteName },
          publisher: { "@type": "NewsMediaOrganization", name: d.siteName, url: `${base}/${locale}`, logo: { "@type": "ImageObject", url: `${base}/brand/icon-512.png` } },
        }}
      />
      <ArticleView
        article={article}
        locale={locale}
        insert={<AdSlot slot="article" locale={locale} className="my-9" />}
        footer={<div className="mt-10 border-t-2 border-ink pt-5"><ShareBar title={article.title} locale={locale} /></div>}
      />

      {related.length > 0 && (
        <section className="mt-16">
          <Folio title={d.readAlso} />
          <div className="mt-6 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <StoryCard key={item.slug} article={item} locale={locale} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
