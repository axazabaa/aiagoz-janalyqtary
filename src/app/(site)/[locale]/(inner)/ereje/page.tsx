import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPostText } from "@/i18n/posts";
import { isLocale } from "@/lib/time";
import { pageMeta } from "@/server/meta";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? pageMeta(locale, "/ereje", { title: getPostText(locale).rulesTitle }) : {};
}

export default async function RulesPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getPostText(locale);
  return (
    <div className="max-w-[46rem]">
      <h1 className="head text-[clamp(2.125rem,1.4rem+3vw,3.25rem)]">{t.rulesTitle}</h1>
      {t.rulesBlocks.map(([title, lines]) => (
        <section key={title} className="mt-8">
          <h2 className="head text-[1.625rem]">{title}</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-lg marker:text-al">
            {lines.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}