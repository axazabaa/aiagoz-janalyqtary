import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { Folio } from "@/components/news/Folio";
import { StoryBrief } from "@/components/news/Story";
import { getDictionary } from "@/i18n/dictionary";
import { formatDay, isLocale } from "@/lib/time";
import { getIssue, listArticles } from "@/server/articles";
import { pageMeta } from "@/server/meta";
import { getIssues, getRubrics } from "@/server/queries";

type Props = { params: Promise<{ locale: string; number: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, number } = await params;
  if (!isLocale(locale) || !/^\d{1,6}$/.test(number)) return {};
  const issue = await getIssue(Number(number));
  return issue ? pageMeta(locale, `/nomir/${number}`, { title: `${getDictionary(locale).issueTitle(issue.number)}, ${formatDay(issue.publishedOn, locale, true)}` }) : {};
}

export default async function IssuePage({ params }: Props) {
  const { locale, number } = await params;
  if (!isLocale(locale) || !/^\d{1,6}$/.test(number)) notFound();
  const issue = await getIssue(Number(number));
  if (!issue) notFound();
  const d = getDictionary(locale);

  const [articles, rubrics, issues] = await Promise.all([
    listArticles(locale, { issueTotalNumber: issue.totalNumber, limit: 100 }),
    getRubrics(),
    getIssues(),
  ]);
  // Соседние номера, а не все подряд: за год их больше пятидесяти.
  const at = issues.findIndex((item) => item.id === issue.id);
  const others = issues.slice(Math.max(0, at - 3), at + 4).filter((item) => item.id !== issue.id);

  return (
    <>
      <Folio
        as="h1"
        title={`№ ${issue.number} (${issue.totalNumber})`}
        aside={formatDay(issue.publishedOn, locale, true)}
      />
      <div className="mt-8 grid items-start gap-x-14 gap-y-10 md:grid-cols-[2fr_3fr]">
        <div className="md:sticky md:top-20">
          {issue.cover && (
            <Image
              src={issue.cover}
              alt={d.issueTitle(issue.number)}
              width={1150}
              height={1660}
              sizes="(min-width: 768px) 440px, 100vw"
              priority
              className="w-full border border-line"
            />
          )}
          {others.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-1">
              {others.map((item) => (
                <li key={item.id}>
                  <Link href={`/${locale}/nomir/${item.totalNumber}`} className="inline-block py-1 font-bold text-kok underline underline-offset-4 hover:text-al">
                    № {item.number}, {formatDay(item.publishedOn, locale)}
                  </Link>
                </li>
              ))}
              <li><Link href={`/${locale}/nomir`} className="inline-block py-1 font-bold text-kok underline underline-offset-4 hover:text-al">{d.issues}</Link></li>
            </ul>
          )}
        </div>
        <div>
          {articles.length === 0 && <p className="text-lg">{d.issueEmpty}</p>}
          {rubrics.map((rubric) => {
            const list = articles.filter((article) => article.rubric.slug === rubric.slug);
            if (list.length === 0) return null;
            return (
              <section key={rubric.id} className="mb-9">
                <h2 className="border-b border-ink pb-1.5 font-serif text-[1.5rem] font-bold text-al italic">
                  {locale === "ru" ? rubric.nameRu : rubric.nameKk}
                </h2>
                <ul className="divide-y divide-line">
                  {list.map((article) => (
                    <li key={article.slug} className="py-4">
                      <StoryBrief article={article} locale={locale} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}
