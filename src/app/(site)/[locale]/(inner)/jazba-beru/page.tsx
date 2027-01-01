import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NewPostView } from "@/components/posts/WriteViews";
import { NewPostDemo } from "@/demo/Cabinet";
import { getPostText } from "@/i18n/posts";
import { DEMO } from "@/lib/demo";
import { findPostRubric } from "@/lib/post-rubrics";
import { isLocale } from "@/lib/time";
import { pageMeta } from "@/server/meta";
import { getReader } from "@/server/reader/session";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getPostText(locale);
  return pageMeta(locale, "/jazba-beru", { title: t.submit, description: t.feedLead });
}

export default async function NewPostPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  if (DEMO) return <NewPostDemo locale={locale} />;
  const rubric = findPostRubric(String((await searchParams).aidar ?? "")) ?? findPostRubric("satu")!;
  return <NewPostView reader={await getReader()} rubric={rubric} locale={locale} />;
}
