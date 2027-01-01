"use client";

import { DirectoryView } from "@/components/city/Directory";
import { OpenPlaces } from "@/components/city/OpenPlaces";
import { PrayerStrip } from "@/components/city/PrayerStrip";
import { LetterForm } from "@/components/posts/account";
import { getPrayerDay, getPrayerRange } from "@/lib/prayer";
import { addDays, dayOf, formatToday, type Locale, localNow } from "@/lib/time";
import type { Place } from "@/server/db/schema";
import { useNow, useQuery } from "./hooks";

/*
 * Страницы показательной версии собраны заранее, поэтому всё, что зависит от даты и часа,
 * браузер считает сам. builtAt – время сборки: с ним совпадает первый показ.
 */

type Base = { locale: Locale; builtAt: number };

export function TodayDemo({ locale, builtAt }: Base) {
  return <>{formatToday(useNow(builtAt), locale)}</>;
}

export function PrayerDemo({ locale, builtAt }: Base) {
  const now = useNow(builtAt);
  const date = dayOf(now);
  const today = getPrayerDay(date);
  if (!today) return null;
  return <PrayerStrip key={date} locale={locale} today={today} tomorrow={getPrayerDay(addDays(date, 1))} renderedAt={now.getTime()} link />;
}

export function PlacesDemo({ places, locale, builtAt }: Base & { places: Place[] }) {
  return <OpenPlaces places={places} locale={locale} now={localNow(useNow(builtAt))} limit={6} />;
}

export function DirectoryDemo({ places, locale, builtAt }: Base & { places: Place[] }) {
  const now = useNow(builtAt);
  const onlyOpen = useQuery()?.get("ashyq") === "1";
  return <DirectoryView key={dayOf(now)} places={places} week={getPrayerRange(dayOf(now), 7)} onlyOpen={onlyOpen} locale={locale} moment={now} />;
}

/** Письмо в редакцию: ссылка с рекламного места сразу открывает вкладку «Реклама». */
export function LetterDemo({ locale }: { locale: Locale }) {
  const kind = useQuery()?.get("tur");
  return <LetterForm key={kind} locale={locale} kind={kind === "ad" || kind === "question" ? kind : "news"} />;
}
