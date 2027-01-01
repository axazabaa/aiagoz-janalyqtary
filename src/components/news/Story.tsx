import Image from "next/image";
import Link from "@/components/Link";
import type { ArticleCard } from "@/server/articles";
import { dayOf, formatDay, type Locale } from "@/lib/time";

type Base = { article: ArticleCard; locale: Locale; className?: string };

export const articleHref = (article: Pick<ArticleCard, "slug">, locale: Locale) =>
  `/${locale}/maqala/${article.slug}`;

function Cover({ article, sizes, ratio, priority }: { article: ArticleCard; sizes: string; ratio: string; priority?: boolean }) {
  if (!article.cover) return null;
  return (
    <div className={`relative overflow-hidden rounded-sm bg-aspan ${ratio}`}>
      <Image
        src={article.cover}
        alt=""
        fill
        sizes={sizes}
        priority={priority}
        style={{ objectPosition: article.coverFocus }}
        className="object-cover"
      />
    </div>
  );
}

/** Главная тема. Заголовок стоит над снимком, как на первой полосе газеты. */
export function LeadStory({ article, locale }: Base) {
  return (
    <article>
      <Link href={articleHref(article, locale)} className="story block">
        <h1 className="head story-title text-[clamp(1.875rem,1.2rem+2.6vw,3.25rem)] leading-[1.02]">{article.title}</h1>
        <p className="mt-3 mb-5 max-w-[60ch] font-serif text-xl leading-normal text-soft">{article.lead}</p>
        <Cover article={article} ratio="aspect-[16/10] sm:aspect-[16/9]" sizes="(min-width: 1024px) 780px, 100vw" priority />
      </Link>
    </article>
  );
}

/** Снимок сверху, текст под ним. */
export function StoryCard({ article, locale, size = "md", ratio = "aspect-[3/2]", className = "" }: Base & { size?: "md" | "lg"; ratio?: string }) {
  return (
    <article className={className}>
      <Link href={articleHref(article, locale)} className="story block">
        <Cover
          article={article}
          ratio={ratio}
          sizes={size === "lg" ? "(min-width: 1024px) 600px, 100vw" : "(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw"}
        />
        <h3 className={`head story-title ${size === "lg" ? "mt-4 text-[clamp(1.625rem,1.3rem+1.4vw,2.375rem)]" : "mt-3 text-[1.5rem]"}`}>
          {article.title}
        </h3>
        <p className={`mt-2 ${size === "lg" ? "text-lg" : ""} opacity-80`}>{article.lead}</p>
      </Link>
    </article>
  );
}

/** Строка списка: небольшой снимок сбоку. */
export function StoryRow({ article, locale, className = "" }: Base) {
  return (
    <article className={className}>
      <Link href={articleHref(article, locale)} className="story grid grid-cols-[1fr_7.5rem] items-start gap-4 sm:grid-cols-[1fr_9.5rem]">
        <div>
          <h3 className="head story-title text-[1.375rem]">{article.title}</h3>
          <p className="mt-1.5 line-clamp-2 text-[0.9375rem] opacity-80">{article.lead}</p>
        </div>
        <Cover article={article} ratio="aspect-[4/3]" sizes="152px" />
      </Link>
    </article>
  );
}

/** Короткая новость без снимка. */
export function StoryBrief({ article, locale, className = "" }: Base) {
  return (
    <article className={className}>
      <Link href={articleHref(article, locale)} className="story block">
        <h3 className="head story-title text-[1.3125rem]">{article.title}</h3>
        <p className="mt-1.5 text-[0.9375rem] text-soft">{article.lead}</p>
      </Link>
    </article>
  );
}

/** Лента рубрики, номера и поиска. */
export function StoryFeed({ articles, locale, showRubric }: { articles: ArticleCard[]; locale: Locale; showRubric?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {articles.map((article) => (
        <li key={article.slug} className="py-6 first:pt-0">
          <Link
            href={articleHref(article, locale)}
            className={`story grid items-start gap-x-7 gap-y-3 ${article.cover ? "sm:grid-cols-[15rem_1fr]" : ""}`}
          >
            <Cover article={article} ratio="aspect-[3/2]" sizes="(min-width: 640px) 240px, 100vw" />
            <div>
              <h2 className="head story-title text-[clamp(1.5rem,1.3rem+0.8vw,1.875rem)]">{article.title}</h2>
              <p className="mt-2 max-w-[62ch] text-soft">{article.lead}</p>
              <p className="mt-2.5 flex flex-wrap gap-x-4 text-[0.9375rem]">
                {showRubric && <span className="font-bold text-al">{article.rubric.name}</span>}
                <time dateTime={article.publishedAt.toISOString()} className="text-soft">
                  {formatDay(dayOf(article.publishedAt), locale, true)}
                </time>
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
