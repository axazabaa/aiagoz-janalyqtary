import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getDictionary } from "@/i18n/dictionary";
import { isLocale } from "@/lib/time";
import { listHistory } from "@/server/directory";
import { pageMeta } from "@/server/meta";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const d = getDictionary(locale);
  return pageMeta(locale, "/tarih", { title: d.history, description: d.historyLead });
}

export default async function HistoryPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const d = getDictionary(locale);
  const events = await listHistory();

  return (
    <>
      <section>
        <h1 className="head text-[clamp(2.375rem,1.4rem+4.2vw,4.25rem)]">{d.historyTitle}</h1>
        <p className="mt-3 max-w-[54ch] font-serif text-[1.375rem] leading-normal text-soft">{d.historyLead}</p>
        <ol className="mt-10">
          {events.map((event, i) => (
            <li key={event.id} className="grid gap-x-10 border-t border-line py-6 sm:grid-cols-[9rem_1fr] sm:py-8 lg:grid-cols-[13rem_1fr_1.2fr]">
              <span className="head text-[clamp(2.75rem,2rem+2.6vw,4.25rem)] leading-[0.85] text-al tabular-nums">{event.year}</span>
              <h2 className={`mt-2 font-serif text-[clamp(1.5rem,1.2rem+1.2vw,2.125rem)] leading-tight font-bold italic sm:mt-0 ${i === events.length - 1 ? "text-jasyl" : "text-kok"}`}>
                «{event.name}»
              </h2>
              <p className="mt-2 text-lg sm:col-start-2 lg:col-start-3 lg:mt-0">{locale === "ru" ? event.textRu : event.textKk}</p>
            </li>
          ))}
        </ol>
        <p className="border-t border-line pt-4 text-[0.9375rem] text-soft">{d.historySource}</p>
      </section>

      <section className="mt-20 grid items-start gap-x-14 gap-y-8 lg:grid-cols-2">
        <figure>
          <Image src="/media/seed/kesene.webp" alt={d.keseneAlt} width={1200} height={900} sizes="(min-width: 1024px) 590px, 100vw" className="w-full rounded-sm bg-aspan" />
          <figcaption className="mt-2.5 text-[0.9375rem] text-soft">{d.photo}: Mikhail Antonov (Xeofox), CC BY-SA 4.0</figcaption>
        </figure>
        <div>
          <h2 className="head text-[clamp(1.875rem,1.4rem+2vw,2.75rem)]">{d.keseneTitle}</h2>
          <div className="prose-news mt-4">
            {d.kesene.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          <dl className="mt-7 grid grid-cols-2 gap-x-8">
            {d.keseneFacts.map(([name, value]) => (
              <div key={name} className="border-t border-line py-3">
                <dt className="text-[0.9375rem] text-soft">{name}</dt>
                <dd className="head text-[1.625rem]">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[0.9375rem] text-soft">{d.keseneSource}</p>
        </div>
      </section>
    </>
  );
}
