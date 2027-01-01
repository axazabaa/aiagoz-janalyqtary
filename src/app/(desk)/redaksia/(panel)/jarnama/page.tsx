import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { AdForm } from "@/components/desk/AdForm";
import { Saved } from "@/components/desk/Saved";
import { SLOT_LABELS } from "@/components/desk/slots";
import { formatDay, localNow } from "@/lib/time";
import { listAdsForDesk } from "@/server/ads";
import { canManageAds } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import type { Ad } from "@/server/db/schema";

export const metadata: Metadata = { title: "Жарнама" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function adState(ad: Ad, today: string): string {
  if (!ad.isActive) return "Тоқтатылған";
  if (ad.startsOn > today) return "Кезекте";
  return ad.endsOn < today ? "Мерзімі бітті" : "Көрсетіліп тұр";
}

export default async function AdsPage({ searchParams }: Props) {
  const user = await requireUser();
  if (!canManageAds(user)) notFound();
  const { jarnama, saqtaldy } = await searchParams;
  const ads = await listAdsForDesk(user);
  const { date } = localNow(new Date());

  if (jarnama) {
    const ad = ads.find((item) => String(item.id) === jarnama) ?? null;
    if (!ad && jarnama !== "jana") notFound();
    return (
      <>
        <Link href="/redaksia/jarnama" className="font-semibold text-kok underline underline-offset-4">Жарнамаға қайту</Link>
        <h1 className="head mt-3 mb-6 text-[2.25rem]">{ad?.titleKk ?? "Жаңа жарнама"}</h1>
        <AdForm ad={ad} />
      </>
    );
  }

  return (
    <>
      <Saved code={saqtaldy} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="head text-[2.25rem]">Жарнама</h1>
        <Link href="/redaksia/jarnama?jarnama=jana" className="button">Жарнама қосу</Link>
      </div>
      {ads.length === 0 ? (
        <p className="mt-8 text-lg">Жарнама жоқ. Бос орындарда «Бұл орынға жарнама беруге болады» деген жазу тұрады.</p>
      ) : (
        <ul className="mt-5 divide-y divide-line bg-white">
          {ads.map((ad) => (
            <li key={ad.id}>
              <Link href={`/redaksia/jarnama?jarnama=${ad.id}`} className="story flex flex-wrap items-baseline justify-between gap-x-6 px-4 py-3.5 hover:bg-aspan sm:px-5">
                <span>
                  <span className="story-title text-lg font-bold">{ad.titleKk}</span>
                  <span className="block text-[0.9375rem] text-soft">
                    {ad.advertiser}. {SLOT_LABELS[ad.slot]}. {formatDay(ad.startsOn, "kk")} – {formatDay(ad.endsOn, "kk")}
                  </span>
                </span>
                <span className="text-[0.9375rem] font-semibold">{adState(ad, date)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
