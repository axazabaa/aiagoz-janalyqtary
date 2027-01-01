import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MyPostView } from "@/components/posts/views";
import { getPostText } from "@/i18n/posts";
import { isLocale } from "@/lib/time";
import { payMethods } from "@/server/payments/orders";
import { getMine } from "@/server/posts/posts";
import { requireReader } from "@/server/reader/session";
import { listPrices } from "@/server/settings";

type Props = { params: Promise<{ locale: string; number: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, number } = await params;
  return { title: isLocale(locale) ? `${getPostText(locale).cabinet}, № ${number.slice(0, 9)}` : undefined, robots: { index: false } };
}

export default async function MyPostPage({ params }: Props) {
  const { locale, number } = await params;
  if (!isLocale(locale) || !/^\d{1,9}$/.test(number)) notFound();
  const reader = await requireReader(locale, `/${locale}/kabinet/${number}`);
  const mine = await getMine(reader, Number(number));
  if (!mine) notFound();
  const [prices, methods] = await Promise.all([listPrices(), payMethods()]);
  return <MyPostView {...mine} prices={prices} methods={methods} locale={locale} now={new Date()} />;
}
