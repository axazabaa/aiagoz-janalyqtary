import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FeedPage, pageFrom } from "@/components/news/FeedPage";
import { Folio } from "@/components/news/Folio";
import { isLocale, type Locale } from "@/lib/time";
import { getRubrics } from "@/server/queries";

type Props = {
  params: Promise<{ locale: string; rubric: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function rubricName(slug: string, locale: Locale): Promise<string | null> {
  const rubric = (await getRubrics()).find((item) => item.slug === slug);
  return rubric ? (locale === "ru" ? rubric.nameRu : rubric.nameKk) : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, rubric } = await params;
  if (!isLocale(locale)) return {};
  return { title: (await rubricName(rubric, locale)) ?? undefined };
}

export default async function RubricPage({ params, searchParams }: Props) {
  const { locale, rubric } = await params;
  if (!isLocale(locale)) notFound();
  const name = await rubricName(rubric, locale);
  if (!name) notFound();
  const page = pageFrom((await searchParams).bet);
  return (
    <>
      <Folio as="h1" title={name} />
      <FeedPage locale={locale} filter={{ rubric }} page={page} path={`/${locale}/janalyq/${rubric}`} />
    </>
  );
}
