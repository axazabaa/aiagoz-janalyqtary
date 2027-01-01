import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CabinetView } from "@/components/posts/views";
import { CabinetDemo } from "@/demo/Cabinet";
import { getPostText } from "@/i18n/posts";
import { DEMO } from "@/lib/demo";
import { isLocale } from "@/lib/time";
import { listMine } from "@/server/posts/posts";
import { requireReader } from "@/server/reader/session";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return { title: isLocale(locale) ? getPostText(locale).myPosts : undefined, robots: { index: false } };
}

export default async function CabinetPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  if (DEMO) return <CabinetDemo locale={locale} />;
  const reader = await requireReader(locale, `/${locale}/kabinet`);
  return <CabinetView reader={reader} rows={await listMine(reader)} locale={locale} now={new Date()} />;
}
