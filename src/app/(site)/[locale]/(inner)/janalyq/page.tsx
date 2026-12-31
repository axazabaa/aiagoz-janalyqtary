import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FeedPage, pageFrom } from "@/components/news/FeedPage";
import { Folio } from "@/components/news/Folio";
import { getDictionary } from "@/i18n/dictionary";
import { isLocale } from "@/lib/time";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { title: getDictionary(locale).allNews } : {};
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
