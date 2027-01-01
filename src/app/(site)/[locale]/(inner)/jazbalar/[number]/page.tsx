import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Gallery } from "@/components/news/Gallery";
import { CountView, PhoneButton, ReportButton, ShareBar } from "@/components/posts/bits";
import { PostGrid } from "@/components/posts/PostCard";
import { getDictionary } from "@/i18n/dictionary";
import { getPostText, timeLeft } from "@/i18n/posts";
import { formatPrice, type PostRubricSlug, postRubricName } from "@/lib/post-rubrics";
import { dayOf, formatDay, isLocale, type Locale } from "@/lib/time";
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

/** Ссылку на объявление часто пересылают. Когда срок вышел, говорим об этом и предлагаем похожие. */
async function PastPost({ locale, rubric }: { locale: Locale; rubric: PostRubricSlug }) {
  const t = getPostText(locale);
  const others = await listLivePosts({ rubric, limit: 8 });
  return (
    <>
      <h1 className="head text-[clamp(2rem,1.3rem+2.8vw,3.125rem)]">{t.pastTitle}</h1>
      <p className="mt-3 max-w-[56ch] text-lg text-soft">{t.pastText}</p>
      <p className="mt-5"><Link href={`/${locale}/jazbalar`} className="button">{t.back}</Link></p>
      {others.length > 0 && <div className="mt-10"><PostGrid posts={others} locale={locale} now={new Date()} /></div>}
    </>
  );
}

export default async function PostPage({ params }: Props) {
  const { locale, number } = await params;
  if (!isLocale(locale)) notFound();
  const post = await load(number);
  if (!post) {
    const past = isNumber(number) ? await findPastPost(Number(number)) : null;
    if (!past) notFound();
    return <PastPost locale={locale} rubric={past.rubric} />;
  }
  const t = getPostText(locale);
  const d = getDictionary(locale);
  const now = new Date();
  const price = formatPrice(post, locale);
  const similar = (await listLivePosts({ rubric: post.rubric as PostRubricSlug, limit: 5 })).filter((item) => item.number !== post.number).slice(0, 4);

  return (
    <>
      <CountView post={post.number} />
      <Link href={`/${locale}/jazbalar`} className="font-semibold text-kok underline underline-offset-4">{t.back}</Link>
      <article className="mt-5 grid items-start gap-x-12 gap-y-8 lg:grid-cols-[1fr_21rem]">
        <div className="min-w-0">
          <p>
            <Link href={`/${locale}/jazbalar?aidar=${post.rubric}`} className="font-serif text-[1.5rem] font-bold text-al italic hover:underline">{postRubricName(post.rubric, locale)}</Link>
          </p>
          <h1 className="head mt-1 mb-6 text-[clamp(2rem,1.3rem+2.8vw,3.125rem)] break-words">{post.title}</h1>
          <Gallery photos={post.photos.map((photo) => ({ ...photo, caption: post.title }))} labels={d.gallery} layout="lead" />
          {post.video && <video src={post.video} controls preload="metadata" playsInline className="mt-3 max-h-[36rem] w-full rounded-sm bg-ink" />}
          <div className="prose-news mt-6 max-w-[43rem] break-words">
            {post.text.split(/\n{2,}|\r\n\r\n/).map((paragraph, i) => (
              <p key={`${i}-${paragraph.slice(0, 12)}`} className="whitespace-pre-line">{paragraph}</p>
            ))}
          </div>
          {post.sourceUrl && (
            <p className="mt-5">{t.source}: <a href={post.sourceUrl} target="_blank" rel="nofollow noopener noreferrer" className="font-semibold break-all text-kok underline underline-offset-4">{post.sourceUrl}</a></p>
          )}
          {post.photos.some((photo) => photo.credit) && <p className="mt-5 text-sm text-soft">{d.photo}: {[...new Set(post.photos.map((photo) => photo.credit).filter(Boolean))].join("; ")}</p>}
          <div className="mt-8"><ShareBar title={post.title} locale={locale} /></div>
        </div>
        <aside className="space-y-5 bg-aspan p-6 lg:sticky lg:top-20">
          {price && <p className="head text-[2rem] text-jasyl">{price}</p>}
          <div>
            <p className="text-lg font-bold">{post.contactName}</p>
            {post.place && <p>{post.place}</p>}
          </div>
          {post.hasPhone ? <PhoneButton number={post.number} title={post.title} locale={locale} /> : <p>{post.isSample ? t.sampleNote : t.noPhone}</p>}
          <p className="text-[0.9375rem]">{t.safety}</p>
          <dl className="space-y-0.5 border-t border-aspan-deep pt-4 text-[0.9375rem] text-soft">
            <div><dt className="sr-only">№</dt><dd>{t.number(post.number)}, {t.views(post.views)}</dd></div>
            <div><dt className="inline">{t.published}: </dt><dd className="inline">{formatDay(dayOf(post.publishedAt), locale)}</dd></div>
            {!post.isSample && <div><dt className="sr-only">{t.timeLeft}</dt><dd>{timeLeft(post.expiresAt, now, t)}</dd></div>}
          </dl>
          <ReportButton number={post.number} locale={locale} />
        </aside>
      </article>
      {similar.length > 0 && (
        <section className="mt-16">
          <h2 className="head mb-5 text-[1.875rem]">{t.similar}</h2>
          <PostGrid posts={similar} locale={locale} now={now} />
        </section>
      )}
    </>
  );
}
