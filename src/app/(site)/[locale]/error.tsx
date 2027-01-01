"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import Link from "@/components/Link";
import { getDictionary } from "@/i18n/dictionary";

/** Сбой на странице. Шапка тоже могла не загрузиться, поэтому здесь есть своя ссылка на главную. */
export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  const locale = usePathname().startsWith("/ru") ? "ru" : "kk";
  const d = getDictionary(locale);
  useEffect(() => console.error(error), [error]);
  return (
    <main id="main" className="wrap py-16">
      <h1 className="head text-[clamp(2.375rem,1.4rem+4.2vw,4.25rem)]">{d.failed}</h1>
      <p className="mt-4 max-w-[56ch] text-lg text-soft">{d.failedText}</p>
      <p className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={() => retry()} className="button">{d.retry}</button>
        <Link href={`/${locale}`} className="button button-quiet">{d.home}</Link>
      </p>
    </main>
  );
}
