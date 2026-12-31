import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Header } from "@/components/layout/Header";
import { isLocale } from "@/lib/time";

export default async function InnerLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <>
      <Header locale={locale} variant="inner" />
      <main id="main" className="wrap pt-8 sm:pt-10">
        {children}
      </main>
    </>
  );
}
