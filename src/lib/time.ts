export type Locale = "kk" | "ru";
export const LOCALES: readonly Locale[] = ["kk", "ru"];
export const isLocale = (value: string): value is Locale => value === "kk" || value === "ru";

/** Аягоз живёт по единому времени Казахстана (UTC+5). */
export const TIME_ZONE = "Asia/Almaty";

export type LocalNow = { date: string; weekday: number; minutes: number };

/** Дата, день недели и минуты от полуночи в Аягозе. */
export function localNow(now: Date): LocalNow {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return {
    date,
    weekday: new Date(`${date}T00:00:00Z`).getUTCDay(),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export const dayOf = (moment: Date): string => localNow(moment).date;

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

const clockOf = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** Момент → "2027-01-05T09:00" по часам Аягоза, в таком виде его понимает поле формы. */
export function toLocal(moment: Date): string {
  const { date, minutes } = localNow(moment);
  return `${date}T${clockOf(minutes)}`;
}

/** Обратно: "2027-01-05T09:00" по часам Аягоза → момент. */
export function fromLocal(value: string): Date {
  const asUtc = Date.parse(`${value}:00Z`);
  const shift = Date.parse(`${toLocal(new Date(asUtc))}:00Z`) - asUtc;
  return new Date(asUtc - shift);
}

/* Названия заданы вручную: в разных версиях Node казахские даты форматируются по-разному. */
const MONTHS: Record<Locale, string[]> = {
  kk: ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"],
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
};
const WEEKDAYS: Record<Locale, string[]> = {
  kk: ["жексенбі", "дүйсенбі", "сейсенбі", "сәрсенбі", "бейсенбі", "жұма", "сенбі"],
  ru: ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"],
};

export function formatDay(date: string, locale: Locale, withYear = false): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const name = MONTHS[locale][month - 1];
  if (!withYear) return `${day} ${name}`;
  return locale === "kk" ? `${year} жылғы ${day} ${name}` : `${day} ${name} ${year} года`;
}

/** «5 қаңтар, 09:00» – для панели, где важен и час. */
export function formatMoment(moment: Date, locale: Locale): string {
  const { date, minutes } = localNow(moment);
  return `${formatDay(date, locale)}, ${clockOf(minutes)}`;
}

export function formatToday(now: Date, locale: Locale): string {
  const { date, weekday } = localNow(now);
  return `${formatDay(date, locale)}, ${WEEKDAYS[locale][weekday]}`;
}

export const toMinutes = (clock: string): number => {
  const [h = 0, m = 0] = clock.split(":").map(Number);
  return h * 60 + m;
};
