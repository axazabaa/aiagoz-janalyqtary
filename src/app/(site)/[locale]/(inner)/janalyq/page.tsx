import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FeedPage } from "@/components/news/FeedPage";
import { Folio } from "@/components/news/Folio";
import { pageFrom } from "@/components/news/Pager";
import { getDictionary } from "@/i18n/dictionary";
import { isLocale } from "@/lib/time";
import { pageMeta } from "@/server/meta";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? pageMeta(locale, "/janalyq", { title: getDictionary(locale).allNews }) : {};
}

export default async function NewsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const page = pageFrom((await searchParams).bet);
  return (
    <>
      <Folio as="h1" title={getDictionary(locale).allNews} />
      <FeedPage locale={locale} filter={{}} page={page} path={`/${locale}/janalyq`} showRubric />
    </>
  );
}
