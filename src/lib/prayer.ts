import { PRAYER_TABLE } from "@/data/prayer-times";
import { PRAYERS, type Prayer, type PrayerDay } from "./prayer-next";
import { addDays } from "./time";

export type { PrayerDay } from "./prayer-next";

const byDate = new Map<string, PrayerDay>(
  PRAYER_TABLE.trim()
    .split("\n")
    .map((line) => {
      const [date = "", ...times] = line.trim().split(/\s+/);
      const day = Object.fromEntries(PRAYERS.map((name, i) => [name, times[i] ?? ""]));
      return [date, { date, times: day as Record<Prayer, string> }];
    }),
);

export const getPrayerDay = (date: string): PrayerDay | null => byDate.get(date) ?? null;

export function getPrayerRange(from: string, days: number): PrayerDay[] {
  return Array.from({ length: days }, (_, i) => getPrayerDay(addDays(from, i))).filter(
    (day) => day !== null,
  );
}
