import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import Link from "@/components/Link";
import { OpenPlaces } from "@/components/city/OpenPlaces";
import { PrayerStrip } from "@/components/city/PrayerStrip";
import { Header } from "@/components/layout/Header";
import { AdSlot } from "@/components/news/AdSlot";
import { Folio } from "@/components/news/Folio";
import { articleHref, LeadStory, StoryBrief, StoryCard, StoryRow } from "@/components/news/Story";
import { PostGrid } from "@/components/posts/PostCard";
import { PlacesDemo, PrayerDemo } from "@/demo/City";
import { LatestDemo } from "@/demo/Feed";
import { CONTACT, getDictionary } from "@/i18n/dictionary";
import { getPostText } from "@/i18n/posts";
import { DEMO } from "@/lib/demo";
import { getPrayerDay } from "@/lib/prayer";
import { parseBody } from "@/lib/richtext";
import { addDays, formatDay, isLocale, localNow } from "@/lib/time";
import { type ArticleCard, getArticle, listArticles, listMostRead } from "@/server/articles";
import { listHistory, listPlaces } from "@/server/directory";
import { pageMeta } from "@/server/meta";
import { listLivePosts } from "@/server/posts/posts";
import { getIssues, getRubrics } from "@/server/queries";
import { siteUrl } from "@/server/site";

const BRIEFS = 4;
const MOST_READ = 5;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? pageMeta(locale, "") : {};
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const d = getDictionary(locale);
  const now = new Date();
  const { date } = localNow(now);

  const p = getPostText(locale);
  const [articles, rubrics, issues, places, history, posts, popular] = await Promise.all([
    listArticles(locale, { limit: 80 }),
    getRubrics(),
    getIssues(),
    listPlaces("food"),
    listHistory(),
    listLivePosts({ limit: 8 }),
    listMostRead(locale, MOST_READ),
  ]);

  const lead = articles.find((article) => article.isLead) ?? articles[0];
  const others = articles.filter((article) => article !== lead);
  // Новости без снимка идут короткой колонкой рядом с главной темой, со снимком – в разделы ниже.
  const briefs = others.filter((article) => !article.cover).slice(0, BRIEFS);
  const inRubric = (slug: string): ArticleCard[] =>
    others
      .filter((article) => article.rubric.slug === slug && article.cover)
      .sort((a, b) => Number(b.isPinned) - Number(a.isPinned));
  const rubric = (slug: string) => {
    const row = rubrics.find((item) => item.slug === slug);
    return { title: (locale === "ru" ? row?.nameRu : row?.nameKk) ?? "", href: `/${locale}/janalyq/${slug}` };
  };
  const seeAll = (slug: string) => (
    <Link href={rubric(slug).href} className="underline-offset-4 hover:underline">{d.all}</Link>
  );

  const [district, ...districtMore] = inRubric("audan-tynysy");
  const news = inRubric("aqparat").slice(0, 4);
  const [sport, ...sportMore] = inRubric("sport");
  const culture = inRubric("ruhaniat").slice(0, 3);
  const [person] = inRubric("enbek-adamy");
  const [past] = inRubric("tarih");
  const personFull = person ? await getArticle(person.slug, locale) : null;
  const quote = parseBody(personFull?.body ?? "").find((block) => block.type === "quote");

  const today = getPrayerDay(date);

  return (
    <>
      <JsonLd
        data={{
          "@type": "NewsMediaOrganization",
          name: d.siteName,
          url: `${siteUrl()}/${locale}`,
          logo: `${siteUrl()}/brand/icon-512.png`,
          foundingDate: "1930-10-04",
          email: CONTACT.email,
          telephone: CONTACT.phones[0],
          address: { "@type": "PostalAddress", streetAddress: d.address, addressCountry: "KZ" },
          sameAs: [CONTACT.instagram],
        }}
      />
      <Header locale={locale} variant="home" />
      <main id="main">
        <div className="wrap grid gap-x-10 gap-y-10 pt-8 sm:pt-10 lg:grid-cols-[1fr_19.5rem] xl:grid-cols-[1fr_21.5rem]">
          {lead ? <LeadStory article={lead} locale={locale} /> : <p>{d.empty}</p>}
          <div>
            <h2 className="border-b-2 border-ink pb-2 font-bold">{d.fresh}</h2>
            <ul className="divide-y divide-line">
              {briefs.map((article) => (
                <li key={article.slug} className="py-4">
                  <StoryBrief article={article} locale={locale} />
                </li>
              ))}
            </ul>
            <Link href={`/${locale}/janalyq`} className="mt-1 inline-block font-bold text-kok underline underline-offset-4 hover:text-al">
              {d.allNews}
            </Link>
            <AdSlot slot="home_side" locale={locale} className="mt-6" />
          </div>
        </div>

        {today && (
          <div className="wrap mt-12">
            {DEMO ? <PrayerDemo locale={locale} builtAt={now.getTime()} /> : <PrayerStrip locale={locale} today={today} tomorrow={getPrayerDay(addDays(date, 1))} renderedAt={now.getTime()} link />}
          </div>
        )}

        <section className="wrap mt-16">
          <Folio title={p.feedTitle} href={`/${locale}/jazbalar`} aside={<Link href={`/${locale}/jazbalar`} className="underline-offset-4 hover:underline">{d.all}</Link>} />
          <div className="mt-4 mb-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
            <p className="max-w-[56ch] text-lg text-soft">{p.feedLead}</p>
            <Link href={`/${locale}/jazba-beru`} className="button bg-al! text-lg hover:bg-[#b80f17]!">{p.submit}</Link>
          </div>
          {DEMO ? <LatestDemo samples={posts} locale={locale} /> : posts.length ? <PostGrid posts={posts} locale={locale} now={now} /> : <p className="text-lg">{p.empty}</p>}
        </section>

        {district && (
          <section className="wrap mt-16">
            <Folio {...rubric("audan-tynysy")} aside={seeAll("audan-tynysy")} />
            <div className="mt-6 grid gap-x-10 gap-y-8 lg:grid-cols-2">
              <StoryCard article={district} locale={locale} size="lg" />
              <ul className="divide-y divide-line">
                {districtMore.slice(0, 3).map((article) => (
                  <li key={article.slug} className="py-5 first:pt-0">
                    <StoryRow article={article} locale={locale} />
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {news.length > 0 && (
          <section className="wrap mt-16">
            <Folio {...rubric("aqparat")} aside={seeAll("aqparat")} />
            <div className="mt-6 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
              {news.map((article) => (
                <StoryCard key={article.slug} article={article} locale={locale} />
              ))}
            </div>
          </section>
        )}

        {sport && (
          <section className="on-blue mt-16 bg-kok py-12 text-white sm:py-14">
            <div className="wrap">
              <div className="folio">
                <h2 className="folio-title">
                  <Link href={rubric("sport").href} className="hover:underline decoration-2 underline-offset-4">{rubric("sport").title}</Link>
                </h2>
                <span className="folio-slash" aria-hidden />
                <div className="folio-aside ml-auto">{seeAll("sport")}</div>
              </div>
              <div className="mt-7 grid gap-x-12 gap-y-9 lg:grid-cols-[5fr_7fr]">
                <StoryCard article={sport} locale={locale} size="lg" ratio="aspect-[4/3] lg:aspect-[5/5]" />
                <ul className="divide-y divide-white/25">
                  {sportMore.slice(0, 5).map((article) => (
                    <li key={article.slug} className="py-5 first:pt-0">
                      <StoryRow article={article} locale={locale} />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        )}

        {person && (
          <section className="wrap mt-16">
            <Folio {...rubric("enbek-adamy")} aside={seeAll("enbek-adamy")} />
            <Link href={articleHref(person, locale)} className="story mt-7 grid items-center gap-x-14 gap-y-7 md:grid-cols-[2fr_3fr]">
              <div className="relative aspect-[4/5] max-h-[34rem] w-full overflow-hidden rounded-sm bg-aspan">
                {person.cover && (
                  <Image src={person.cover} alt="" fill sizes="(min-width: 768px) 460px, 100vw" style={{ objectPosition: person.coverFocus }} className="object-cover" />
                )}
              </div>
              <div>
                {quote?.type === "quote" && (
                  <blockquote className="font-serif text-[clamp(1.375rem,1.1rem+1.5vw,2.125rem)] leading-[1.3] font-semibold text-jasyl italic">
                    «{quote.content.map((part) => part.text).join("")}»
                  </blockquote>
                )}
                <h3 className="head story-title mt-7 text-[1.875rem]">{person.title}</h3>
                <p className="mt-2 max-w-[56ch] text-lg text-soft">{person.lead}</p>
              </div>
            </Link>
          </section>
        )}

        <div className="wrap mt-16">
          <AdSlot slot="home_wide" locale={locale} />
        </div>

        {popular.length === MOST_READ && (
          <section className="wrap mt-16">
            <Folio title={d.mostRead} />
            <ol className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-5">
              {popular.map((article, i) => (
                <li key={article.slug} className="grid grid-cols-[2.25rem_1fr] gap-x-3 lg:block">
                  <span aria-hidden className="head text-[2.5rem] leading-none text-aspan-deep tabular-nums">{i + 1}</span>
                  <Link href={articleHref(article, locale)} className="story block lg:mt-2"><span className="head story-title text-[1.3125rem]">{article.title}</span></Link>
                </li>
              ))}
            </ol>
          </section>
        )}

        {culture.length > 0 && (
          <section className="wrap mt-16">
            <Folio {...rubric("ruhaniat")} aside={seeAll("ruhaniat")} />
            <div className="mt-6 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
              {culture.map((article) => (
                <StoryCard key={article.slug} article={article} locale={locale} />
              ))}
            </div>
          </section>
        )}

        <section className="wrap mt-16">
          <Folio {...rubric("tarih")} aside={seeAll("tarih")} />
          <div className="mt-6 grid gap-x-12 gap-y-10 lg:grid-cols-2">
            {past && <StoryCard article={past} locale={locale} size="lg" />}
            <div>
              <h3 className="head text-[1.625rem]">
                <Link href={`/${locale}/tarih`} className="hover:underline">{d.historyTitle}</Link>
              </h3>
              <p className="mt-2 text-soft">{d.historyLead}</p>
              <ol className="mt-5">
                {history.map((event, i) => (
                  <li key={event.id} className="grid grid-cols-[4.5rem_1rem_1fr] items-baseline gap-x-3">
                    <span className="head text-right text-[1.5rem] text-al tabular-nums">{event.year}</span>
                    <span aria-hidden className="relative h-full">
                      <span className={`absolute inset-x-0 mx-auto w-0.5 bg-aspan-deep ${i === 0 ? "top-4 bottom-0" : i === history.length - 1 ? "top-0 h-4" : "inset-y-0"}`} />
                      <span className="absolute inset-x-0 top-3 mx-auto size-2.5 rounded-full bg-kok" />
                    </span>
                    <span className="py-2 text-lg font-semibold">«{event.name}»</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section className="wrap mt-16 grid gap-x-12 gap-y-14 lg:grid-cols-[3fr_2fr]">
          <div>
            <Folio title={d.directory} href={`/${locale}/anyqtamalyq`} aside={<Link href={`/${locale}/anyqtamalyq`} className="underline-offset-4 hover:underline">{d.all}</Link>} />
            {DEMO ? <PlacesDemo places={places} locale={locale} builtAt={now.getTime()} /> : <OpenPlaces places={places} locale={locale} now={localNow(now)} limit={6} />}
          </div>
          <div>
            <Folio title={d.issues} href={`/${locale}/nomir`} aside={<Link href={`/${locale}/nomir`} className="underline-offset-4 hover:underline">{d.all}</Link>} />
            <ul className="mt-6 grid grid-cols-2 gap-6">
              {issues.slice(0, 2).map((issue) => (
                <li key={issue.id}>
                  <Link href={`/${locale}/nomir/${issue.totalNumber}`} className="story block">
                    {issue.cover && (
                      <Image src={issue.cover} alt="" width={400} height={577} sizes="(min-width: 1024px) 220px, 45vw" className="h-auto w-full border border-line" />
                    )}
                    <span className="story-title mt-3 block font-serif text-lg font-bold text-al">№ {issue.number} ({issue.totalNumber})</span>
                    <span className="block text-[0.9375rem] text-soft">{formatDay(issue.publishedOn, locale, true)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="wrap mt-16">
          <div className="grid items-center gap-x-12 gap-y-6 bg-aspan px-6 py-8 sm:px-10 sm:py-10 lg:grid-cols-[1fr_auto]">
            <div>
              <h2 className="head text-[clamp(1.75rem,1.4rem+1.4vw,2.375rem)]">{p.jerlesTitle}</h2>
              <p className="mt-2 max-w-[60ch] text-lg">{p.jerlesLead}</p>
            </div>
            <p className="flex flex-wrap gap-3">
              <Link href={`/${locale}/jerlester`} className="button">{d.open}</Link>
              <Link href={`/${locale}/hat`} className="button button-quiet bg-white!">{p.letterTitle}</Link>
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
