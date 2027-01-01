import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { LoginForm } from "@/components/posts/account";
import { getPostText } from "@/i18n/posts";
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
  const next = safeNext((await searchParams).next, `/${locale}/kabinet`);
  if (await getReader()) redirect(next);
  const t = getPostText(locale);
  return (
    <>
      <h1 className="head text-[clamp(2.125rem,1.4rem+3vw,3.25rem)]">{t.loginTitle}</h1>
      <p className="mt-2 mb-7 max-w-[52ch] text-lg text-soft">{t.loginLead}</p>
      <LoginForm locale={locale} next={next} />
    </>
  );
}
