import { type LocalNow, toMinutes } from "./time";

/* Отдельно от таблицы на весь год: этот файл уходит в браузер, таблица остаётся на сервере. */

export const PRAYERS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"] as const;
export type Prayer = (typeof PRAYERS)[number];
export type PrayerDay = { date: string; times: Record<Prayer, string> };
export type NextPrayer = { prayer: Prayer; time: string; inMinutes: number; tomorrow: boolean };

/** Восход – не намаз, поэтому ближайшим временем он не считается. */
export function nextPrayer(today: PrayerDay, tomorrow: PrayerDay | null, now: LocalNow): NextPrayer | null {
  for (const prayer of PRAYERS) {
    if (prayer === "sunrise") continue;
    const time = today.times[prayer];
    const inMinutes = toMinutes(time) - now.minutes;
    if (inMinutes > 0) return { prayer, time, inMinutes, tomorrow: false };
  }
  if (!tomorrow) return null;
  const time = tomorrow.times.fajr;
  return { prayer: "fajr", time, inMinutes: toMinutes(time) + 1440 - now.minutes, tomorrow: true };
}
