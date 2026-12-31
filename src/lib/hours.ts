import type { OpeningHours } from "@/server/db/schema";
import { type LocalNow, toMinutes } from "./time";

export type OpenState =
  | { state: "unknown" }
  | { state: "always" }
  | { state: "open"; until: string }
  | { state: "closed"; opensAt: string | null };

const forDay = (hours: OpeningHours, weekday: number): [string, string] | null => {
  const value = hours[String(weekday)] ?? hours["*"];
  return Array.isArray(value) ? value : null;
};

/** Учитывает заведения, которые закрываются после полуночи (11:00–02:00). */
export function openState(hours: OpeningHours | null, now: LocalNow): OpenState {
  if (!hours) return { state: "unknown" };
  if (hours.always) return { state: "always" };

  const yesterday = forDay(hours, (now.weekday + 6) % 7);
  if (yesterday) {
    const [open, close] = yesterday;
    if (toMinutes(close) <= toMinutes(open) && now.minutes < toMinutes(close)) {
      return { state: "open", until: close };
    }
  }

  const today = forDay(hours, now.weekday);
  if (!today) return { state: "closed", opensAt: null };
  const [open, close] = today;
  const from = toMinutes(open);
  const to = toMinutes(close) <= from ? toMinutes(close) + 1440 : toMinutes(close);
  if (now.minutes >= from && now.minutes < to) return { state: "open", until: close };
  return { state: "closed", opensAt: now.minutes < from ? open : null };
}
