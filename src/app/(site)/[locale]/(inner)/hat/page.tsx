import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LetterForm } from "@/components/posts/account";
import { LetterDemo } from "@/demo/City";
import { CONTACT, getDictionary } from "@/i18n/dictionary";
import { getPostText } from "@/i18n/posts";
import { DEMO } from "@/lib/demo";
import { isLocale } from "@/lib/time";
import { pageMeta } from "@/server/meta";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getPostText(locale);
  return pageMeta(locale, "/hat", { title: t.letterTitle, description: t.letterLead });
}

export default async function LetterPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getPostText(locale);
  const d = getDictionary(locale);
  const { tur } = await searchParams;
  const kind = tur === "ad" || tur === "question" ? tur : "news";
  return (
    <div className="grid items-start gap-x-14 gap-y-10 lg:grid-cols-[1fr_20rem]">
      <div>
        <h1 className="head text-[clamp(2.125rem,1.4rem+3vw,3.25rem)]">{t.letterTitle}</h1>
        <p className="mt-2 mb-7 max-w-[52ch] text-lg text-soft">{t.letterLead}</p>
        {DEMO ? <LetterDemo locale={locale} /> : <LetterForm locale={locale} kind={kind} />}
      </div>
      <address className="space-y-1 bg-aspan p-6 not-italic">
        <h2 className="mb-2 text-lg font-bold">{d.contacts}</h2>
        <p>{d.address}</p>
        <p>{d.secretary}: {CONTACT.secretaryPhone}</p>
        {CONTACT.phones.map((phone) => <p key={phone}><a href={`tel:${phone.replace(/\s/g, "")}`} className="inline-block py-1 font-semibold text-kok underline underline-offset-4">{phone}</a></p>)}
        <p><a href={`mailto:${CONTACT.email}`} className="inline-block py-1 font-semibold break-all text-kok underline underline-offset-4">{CONTACT.email}</a></p>
      </address>
    </div>
  );
}