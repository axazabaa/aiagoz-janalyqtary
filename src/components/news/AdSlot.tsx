import Image from "next/image";
import Link from "@/components/Link";
import { getDictionary } from "@/i18n/dictionary";
import type { Locale } from "@/lib/time";
import { pickAd } from "@/server/ads";
import type { Ad } from "@/server/db/schema";

/** Рекламное место. Пока оно свободно, показывает приглашение разместиться. */
export async function AdSlot({ slot, locale, className = "" }: { slot: Ad["slot"]; locale: Locale; className?: string }) {
  const d = getDictionary(locale);
  const ad = await pickAd(slot);

  const title = ad ? ((locale === "ru" && ad.titleRu) || ad.titleKk) : d.adFree;
  const text = ad ? ((locale === "ru" && ad.textRu) || ad.textKk) : d.adFreeText;
  const wide = slot === "home_wide";

  const body = (
    <>
      {ad?.image && (
        <Image src={ad.image} alt="" width={640} height={400} sizes="(min-width: 640px) 320px, 100vw" className={`rounded-sm object-cover ${wide ? "aspect-[5/2] w-full sm:w-72" : "aspect-[8/5] w-full"}`} />
      )}
      <span className="min-w-0">
        <span className="head block text-[1.5rem]">{title}</span>
        {text && <span className="mt-1.5 block">{text}</span>}
        {!ad && <span className="mt-3 inline-block font-bold text-kok underline underline-offset-4">{d.adAction}</span>}
      </span>
    </>
  );
  const layout = `flex gap-6 ${wide ? "flex-col sm:flex-row sm:items-center" : "flex-col"}`;

  return (
    <aside aria-label={d.adLabel} className={`bg-aspan font-sans text-base leading-normal text-ink ${wide ? "px-6 py-6 sm:px-9 sm:py-7" : "p-5"} ${className}`}>
      <p className="mb-3 text-sm text-soft">{d.adLabel}</p>
      {ad ? (
        ad.url ? (
          <a href={ad.url} target="_blank" rel="sponsored noopener noreferrer" className={layout}>{body}</a>
        ) : (
          <div className={layout}>{body}</div>
        )
      ) : (
        <Link href={`/${locale}/hat?tur=ad`} className={layout}>{body}</Link>
      )}
    </aside>
  );
}
