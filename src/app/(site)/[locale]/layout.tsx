import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { fontVariables } from "@/app/fonts";
import { Footer } from "@/components/layout/Footer";
import { getDictionary } from "@/i18n/dictionary";
import { isLocale, LOCALES } from "@/lib/time";
import "@/app/globals.css";

export const dynamic = "force-dynamic";
export const dynamicParams = false;
export const generateStaticParams = () => LOCALES.map((locale) => ({ locale }));

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export const viewport: Viewport = { themeColor: "#194599" };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const d = getDictionary(locale);
  return {
    title: { default: `${d.siteName}. ${d.tagline}`, template: `%s | ${d.siteName}` },
    description: d.description,
  };
}

export default async function SiteLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const d = getDictionary(locale);
  return (
    <html lang={locale} className={fontVariables}>
      <body>
        <a href="#main" className="absolute top-2 left-2 z-50 -translate-y-20 rounded bg-white px-4 py-3 font-bold text-kok focus:translate-y-0">
          {d.skip}
        </a>
        {children}
        <Footer locale={locale} />
      </body>
    </html>
  );
}
