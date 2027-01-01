import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DirectoryView } from "@/components/city/Directory";
import { DirectoryDemo } from "@/demo/City";
import { getDictionary } from "@/i18n/dictionary";
import { DEMO } from "@/lib/demo";
import { getPrayerRange } from "@/lib/prayer";
import { dayOf, isLocale } from "@/lib/time";
import { listPlaces } from "@/server/directory";
import { pageMeta } from "@/server/meta";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const d = getDictionary(locale);
  return pageMeta(locale, "/anyqtamalyq", { title: d.directoryTitle, description: d.directoryLead });
}

export default async function DirectoryPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const moment = new Date();
  const places = await listPlaces();
  if (DEMO) return <DirectoryDemo places={places} locale={locale} builtAt={moment.getTime()} />;
  return <DirectoryView places={places} week={getPrayerRange(dayOf(moment), 7)} onlyOpen={(await searchParams).ashyq === "1"} locale={locale} moment={moment} />;
}
