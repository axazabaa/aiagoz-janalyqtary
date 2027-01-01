import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { fontVariables } from "@/app/fonts";
import { Footer } from "@/components/layout/Footer";
import { Visit } from "@/components/layout/Visit";
import { DemoBar } from "@/demo/Bar";
import { WAIT } from "@/demo/wait";
import { getDictionary } from "@/i18n/dictionary";
import { DEMO } from "@/lib/demo";
import { isLocale, LOCALES } from "@/lib/time";
import { pageMeta } from "@/server/meta";
import { siteUrl } from "@/server/site";
import "@/app/globals.css";

export const dynamic = "force-dynamic";
export const dynamicParams = false;
export const generateStaticParams = () => LOCALES.map((locale) => ({ locale }));

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export const viewport: Viewport = { themeColor: "#194599" };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return { title: `${getDictionary("kk").notFound} | ${getDictionary("kk").siteName}` };
  const d = getDictionary(locale);
  const { openGraph, twitter, description } = pageMeta(locale, "");
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: `${d.siteName}. ${d.tagline}`, template: `%s | ${d.siteName}` },
    description,
    applicationName: d.siteName,
    openGraph,
    twitter,
    formatDetection: { telephone: false },
    // Коды подтверждения из кабинетов Google и Яндекса, когда сайт туда добавят.
    verification: {
      ...(process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : {}),
      ...(process.env.YANDEX_VERIFICATION ? { yandex: process.env.YANDEX_VERIFICATION } : {}),
    },
  };
}

export default async function SiteLayout({ children, params }: Props) {
  const { locale } = await params;
  // Незнакомый адрес вроде /abc: страница сама ответит «404», здесь ей нужна только обёртка со стилями.
  if (!isLocale(locale)) return <html lang="kk" className={fontVariables}><body>{children}</body></html>;
  const d = getDictionary(locale);
  return (
    <html lang={locale} className={fontVariables} suppressHydrationWarning={DEMO}>
      <body>
        <a href="#main" className="absolute top-2 left-2 z-50 -translate-y-20 rounded bg-white px-4 py-3 font-bold text-kok focus:translate-y-0">
          {d.skip}
        </a>
        {DEMO && <script dangerouslySetInnerHTML={{ __html: WAIT }} />}
        {DEMO && <DemoBar place={locale} />}
        {children}
        <Footer locale={locale} />
        <Visit />
      </body>
    </html>
  );
}
