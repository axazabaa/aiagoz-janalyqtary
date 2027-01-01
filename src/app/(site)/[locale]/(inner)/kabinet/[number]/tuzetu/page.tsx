import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { EditPostView } from "@/components/posts/WriteViews";
import { getPostText } from "@/i18n/posts";
import { isLocale } from "@/lib/time";
import { getMine } from "@/server/posts/posts";
import { requireReader } from "@/server/reader/session";

type Props = { params: Promise<{ locale: string; number: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return { title: isLocale(locale) ? getPostText(locale).editTitle : undefined, robots: { index: false } };
}

export default async function EditPostPage({ params }: Props) {
  const { locale, number } = await params;
  if (!isLocale(locale) || !/^\d{1,9}$/.test(number)) notFound();
  const reader = await requireReader(locale, `/${locale}/kabinet/${number}/tuzetu`);
  const mine = await getMine(reader, Number(number));
  if (!mine) notFound();
  const { post, photos } = mine;
  if (post.status === "rejected" || post.status === "removed") redirect(`/${locale}/kabinet/${number}`);
  return <EditPostView post={post} photos={photos} reader={reader} locale={locale} />;
}
