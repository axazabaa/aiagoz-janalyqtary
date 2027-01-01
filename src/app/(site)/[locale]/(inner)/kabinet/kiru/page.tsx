import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { LoginView } from "@/components/posts/WriteViews";
import { CabinetDemo } from "@/demo/Cabinet";
import { getPostText } from "@/i18n/posts";
import { DEMO } from "@/lib/demo";
import { safeNext } from "@/lib/safe-next";
import { isLocale } from "@/lib/time";
import { getReader } from "@/server/reader/session";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return { title: isLocale(locale) ? getPostText(locale).loginTitle : undefined, robots: { index: false } };
}

export default async function ReaderLoginPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  if (DEMO) return <CabinetDemo locale={locale} />;
  const next = safeNext((await searchParams).next, `/${locale}/kabinet`);
  if (await getReader()) redirect(next);
  return <LoginView locale={locale} next={next} />;
}
