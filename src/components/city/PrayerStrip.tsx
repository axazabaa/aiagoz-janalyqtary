"use client";

import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { getDictionary } from "@/i18n/dictionary";
import type { PrayerDay } from "@/lib/prayer";
import { nextPrayer, PRAYERS } from "@/lib/prayer-next";
import { type Locale, localNow } from "@/lib/time";

type Props = {
  locale: Locale;
  today: PrayerDay;
  tomorrow: PrayerDay | null;
  /** Время сервера: первый показ в браузере совпадает с тем, что пришло. */
  renderedAt: number;
  link?: boolean;
};

export function PrayerStrip({ locale, today, tomorrow, renderedAt, link }: Props) {
  const d = getDictionary(locale);
  const [moment, setMoment] = useState(renderedAt);

  useEffect(() => {
    const tick = () => setMoment(Date.now());
    tick();
    const timer = setInterval(tick, 20_000);
    return () => clearInterval(timer);
  }, []);

  const now = localNow(new Date(moment));
  // Вкладка могла остаться открытой после полуночи: тогда «завтра» уже наступило.
  const day = tomorrow && now.date === tomorrow.date ? tomorrow : today;
  const next = nextPrayer(day, day === today ? tomorrow : null, now);

  return (
    <section aria-label={d.prayer} className="grid items-center gap-x-10 gap-y-4 bg-aspan px-5 py-5 sm:px-8 lg:grid-cols-[auto_1fr]">
      <div className="min-w-56">
        <h2 className="head text-[1.5rem]">
          {link ? (
            <Link href={`/${locale}/anyqtamalyq#namaz`} className="hover:underline">{d.prayer}</Link>
          ) : (
            d.prayer
          )}
        </h2>
        {next && (
          <p className="mt-1 text-[0.9375rem]">
            {d.prayerNext(d.prayerNames[next.prayer])}, {d.prayerLeft(Math.floor(next.inMinutes / 60), next.inMinutes % 60)}
          </p>
        )}
      </div>
      <dl className="grid grid-cols-3 gap-y-2 sm:grid-cols-6">
        {PRAYERS.map((prayer) => {
          const isNext = next?.prayer === prayer && !next.tomorrow;
          return (
            <div
              key={prayer}
              className={`rounded-sm px-3 py-2 ${isNext ? "bg-kok text-white" : ""} ${prayer === "sunrise" ? "text-soft" : ""}`}
            >
              <dt className="text-[0.9375rem]">{d.prayerNames[prayer]}</dt>
              <dd className="head text-[1.75rem] tabular-nums">{day.times[prayer]}</dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
