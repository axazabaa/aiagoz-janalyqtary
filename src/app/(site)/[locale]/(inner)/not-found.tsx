"use client";

import { usePathname } from "next/navigation";
import Link from "@/components/Link";
import { getDictionary } from "@/i18n/dictionary";

export default function NotFound() {
  const locale = usePathname().startsWith("/ru") ? "ru" : "kk";
  const d = getDictionary(locale);
  return (
    <div className="py-10">
      <h1 className="head text-[clamp(2.375rem,1.4rem+4.2vw,4.25rem)]">{d.notFound}</h1>
      <p className="mt-6 flex flex-wrap gap-3">
        <Link href={`/${locale}`} className="button">{d.home}</Link>
        <Link href={`/${locale}/izdeu`} className="button button-quiet">{d.search}</Link>
      </p>
    </div>
  );
}
