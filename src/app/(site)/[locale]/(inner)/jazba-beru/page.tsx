import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LoginForm } from "@/components/posts/account";
import { PostForm } from "@/components/posts/PostForm";
import { Steps } from "@/components/posts/Steps";
import { getPostText } from "@/i18n/posts";
import { formatPhone } from "@/lib/phone";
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
  const t = getPostText(locale);
  const reader = await getReader();
  const rubric = findPostRubric(String((await searchParams).aidar ?? "")) ?? findPostRubric("satu")!;

  return (
    <>
      <h1 className="head text-[clamp(2.125rem,1.4rem+3vw,3.25rem)]">{t.formTitle}</h1>
      <Steps names={rubric.free ? t.stepsFree : t.steps} current={0} />
      {reader ? (
        <PostForm
          locale={locale}
          initial={{ number: null, live: false, rubric: rubric.slug, title: "", text: "", priceKind: "fixed", price: "", place: "", sourceUrl: "", contactName: reader.name ?? "", contactPhone: formatPhone(reader.phone), photos: [], video: null }}
        />
      ) : (
        <section>
          <h2 className="head text-[1.625rem]">{t.loginTitle}</h2>
          <p className="mt-1 mb-5 max-w-[52ch] text-lg text-soft">{t.loginLead}</p>
          <LoginForm locale={locale} next={`/${locale}/jazba-beru?aidar=${rubric.slug}`} />
        </section>
      )}
    </>
  );
}
