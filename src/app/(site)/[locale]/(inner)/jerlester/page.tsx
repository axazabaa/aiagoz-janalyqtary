import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { getDictionary } from "@/i18n/dictionary";
import { getPostText } from "@/i18n/posts";
import { isLocale } from "@/lib/time";
import { pageMeta } from "@/server/meta";
import { listLivePosts } from "@/server/posts/posts";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getPostText(locale);
  return pageMeta(locale, "/jerlester", { title: t.jerlesTitle, description: t.jerlesLead });
}

export default async function DiasporaPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getPostText(locale);
  const letters = await listLivePosts({ rubric: "jerles", limit: 60 });
  return (
    <>
      <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-[3fr_2fr]">
        <figure className="order-2 lg:order-none">
          <Image src="/media/seed/tarbagatai.webp" alt="" width={1280} height={960} sizes="(min-width: 1024px) 700px, 100vw" priority className="aspect-[2/1] w-full rounded-sm object-cover" />
          <figcaption className="mt-2 text-sm text-soft">{getDictionary(locale).photo}: Tarbagatai2018, CC BY-SA 4.0</figcaption>
        </figure>
        <div>
          <h1 className="head text-[clamp(2.125rem,1.4rem+3vw,3.25rem)]">{t.jerlesTitle}</h1>
          <p className="mt-3 text-lg text-soft">{t.jerlesLead}</p>
          <Link href={`/${locale}/jazba-beru?aidar=jerles`} className="button mt-5 text-lg">{t.jerlesAction}</Link>
        </div>
      </div>
      {letters.length === 0 ? (
        <p className="mt-12 text-lg">{t.jerlesEmpty}</p>
      ) : (
        <ul className="mt-14 grid gap-x-12 gap-y-12 lg:grid-cols-2">
          {letters.map((letter) => (
            <li key={letter.number}>
              <article>
                {letter.video ? (
                  <video src={letter.video} controls preload="metadata" playsInline className="aspect-video w-full rounded-sm bg-ink" />
                ) : letter.photos[0] ? (
                  <Link href={`/${locale}/jazbalar/${letter.number}`} className="relative block aspect-[3/2] overflow-hidden rounded-sm bg-aspan">
                    <Image src={letter.photos[0].path} alt="" fill sizes="(min-width: 1024px) 580px, 100vw" className="object-cover" />
                  </Link>
                ) : null}
                <p className="mt-4 flex justify-between gap-4"><span className="font-bold text-al">{letter.place}</span>{letter.isSample && <span className="text-soft">{t.sample}</span>}</p>
                <h2 className="head mt-1 text-[1.75rem]"><Link href={`/${locale}/jazbalar/${letter.number}`} className="hover:underline">{letter.title}</Link></h2>
                <p className="mt-2 font-serif text-lg leading-relaxed whitespace-pre-line">{letter.text}</p>
                <p className="mt-2 font-serif text-lg font-bold text-jasyl italic">{letter.contactName}</p>
              </article>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}