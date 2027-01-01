import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { Folio } from "@/components/news/Folio";
import { getDictionary } from "@/i18n/dictionary";
import { formatDay, isLocale } from "@/lib/time";
import { pageMeta } from "@/server/meta";
import { getIssues } from "@/server/queries";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const d = getDictionary(locale);
  return pageMeta(locale, "/nomir", { title: d.issues, description: d.issuesLead });
}

/** Архив номеров. По годам: внутри года нумерация начинается заново. */
export default async function IssuesPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const d = getDictionary(locale);
  const issues = await getIssues();
  const years = [...new Set(issues.map((issue) => issue.publishedOn.slice(0, 4)))];

  return (
    <>
      <Folio as="h1" title={d.issues} />
      <p className="mt-4 max-w-[58ch] text-lg text-soft">{d.issuesLead}</p>
      {years.map((year) => (
        <section key={year} className="mt-10">
          <h2 className="head text-[1.875rem]">{year}</h2>
          <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-3 lg:grid-cols-5">
            {issues.filter((issue) => issue.publishedOn.startsWith(year)).map((issue) => (
              <li key={issue.id}>
                <Link href={`/${locale}/nomir/${issue.totalNumber}`} className="story block">
                  <span className="relative block aspect-[5/7] overflow-hidden border border-line bg-aspan">
                    {issue.cover ? (
                      <Image src={issue.cover} alt="" fill sizes="(min-width: 1024px) 220px, 45vw" className="object-cover object-top" />
                    ) : (
                      <span aria-hidden className="grid h-full place-items-center font-serif text-[2.5rem] font-bold text-aspan-deep italic">№ {issue.number}</span>
                    )}
                  </span>
                  <span className="story-title mt-3 block font-serif text-lg font-bold text-al">№ {issue.number} ({issue.totalNumber})</span>
                  <span className="block text-[0.9375rem] text-soft">{formatDay(issue.publishedOn, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
