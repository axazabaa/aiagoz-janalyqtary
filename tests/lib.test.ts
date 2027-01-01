import { describe, expect, it } from "vitest";
import { openState } from "@/lib/hours";
import { getPrayerDay } from "@/lib/prayer";
import { nextPrayer } from "@/lib/prayer-next";
import { parseBody, parseInline } from "@/lib/richtext";
import { slugify } from "@/lib/slug";
import { addDays, formatDay, fromLocal, localNow, toLocal } from "@/lib/time";

const at = (clock: string, weekday = 4, date = "2026-12-31") => {
  const [h = 0, m = 0] = clock.split(":").map(Number);
  return { date, weekday, minutes: h * 60 + m };
};

describe("время Аягоза", () => {
  it("UTC+5: вечером 31-го по Гринвичу в Аягозе уже 1 января", () => {
    expect(localNow(new Date("2026-12-31T19:30:00Z"))).toEqual({ date: "2027-01-01", weekday: 5, minutes: 30 });
  });
  it("время из формы туда и обратно не сдвигается", () => {
    expect(fromLocal("2027-01-05T09:00").toISOString()).toBe("2027-01-05T04:00:00.000Z");
    expect(toLocal(new Date("2026-12-31T19:30:00Z"))).toBe("2027-01-01T00:30");
    expect(toLocal(fromLocal("2027-07-14T23:59"))).toBe("2027-07-14T23:59");
  });
  it("дни переходят через год", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("даты на двух языках", () => {
    expect(formatDay("2026-12-26", "kk", true)).toBe("2026 жылғы 26 желтоқсан");
    expect(formatDay("2026-12-26", "ru", true)).toBe("26 декабря 2026 года");
  });
});

describe("намаз", () => {
  const today = getPrayerDay("2026-12-31");
  const tomorrow = getPrayerDay("2027-01-01");
  if (!today) throw new Error("нет расписания");

  it("ближайший намаз сегодня", () => {
    expect(nextPrayer(today, tomorrow, at("12:00"))).toMatchObject({ prayer: "asr", time: "14:13", inMinutes: 133, tomorrow: false });
  });
  it("восход намазом не считается", () => {
    expect(nextPrayer(today, tomorrow, at("06:00"))?.prayer).toBe("dhuhr");
  });
  it("после иша показывает завтрашний фаджр", () => {
    expect(nextPrayer(today, tomorrow, at("23:00"))).toMatchObject({ prayer: "fajr", inMinutes: 413, tomorrow: true });
  });
  it("расписание есть на каждый день 2027 года", () => {
    for (let day = "2027-01-01"; day <= "2027-12-31"; day = addDays(day, 1)) {
      expect(getPrayerDay(day), day).not.toBeNull();
    }
  });
});

describe("часы работы", () => {
  const late = { "*": ["11:00", "02:00"] as [string, string] };
  it("после полуночи заведение ещё открыто", () => {
    expect(openState(late, at("01:30"))).toEqual({ state: "open", until: "02:00" });
    expect(openState(late, at("02:00"))).toEqual({ state: "closed", opensAt: "11:00" });
    expect(openState(late, at("23:59"))).toEqual({ state: "open", until: "02:00" });
  });
  it("закрытие ровно в полночь", () => {
    const hours = { "*": ["11:00", "00:00"] as [string, string] };
    expect(openState(hours, at("23:59"))).toEqual({ state: "open", until: "00:00" });
    expect(openState(hours, at("00:00"))).toEqual({ state: "closed", opensAt: "11:00" });
  });
  it("у отдельного дня свои часы", () => {
    const hours = { "*": ["08:30", "22:30"] as [string, string], "4": ["10:00", "23:00"] as [string, string] };
    expect(openState(hours, at("09:00", 4))).toEqual({ state: "closed", opensAt: "10:00" });
    expect(openState(hours, at("09:00", 5))).toEqual({ state: "open", until: "22:30" });
  });
  it("круглосуточно и неизвестно", () => {
    expect(openState({ always: true }, at("03:00"))).toEqual({ state: "always" });
    expect(openState(null, at("03:00"))).toEqual({ state: "unknown" });
  });
});

describe("разметка статьи", () => {
  it("разбирает абзацы, подзаголовки, списки, цитаты и таблицы", () => {
    const blocks = parseBody("Бірінші\nжол.\n\n## Тақырып\n\n- бір\n- екі\n\n> Сөз\n— Автор\n\n| А | Б |\n| 1 | 2 |");
    expect(blocks).toEqual([
      { type: "paragraph", content: [{ text: "Бірінші жол." }] },
      { type: "heading", text: "Тақырып" },
      { type: "list", items: [[{ text: "бір" }], [{ text: "екі" }]] },
      { type: "quote", content: [{ text: "Сөз" }], by: "Автор" },
      { type: "table", head: ["А", "Б"], rows: [["1", "2"]] },
    ]);
  });
  it("выделение", () => {
    expect(parseInline("бұл **маңызды** сөз")).toEqual([{ text: "бұл " }, { text: "маңызды", strong: true }, { text: " сөз" }]);
  });
  it("ссылки: только обычные адреса и свои страницы", () => {
    expect(parseInline("толығырақ [мына жерде](https://example.kz/a) және [осында](/kk/tarih)")).toEqual([
      { text: "толығырақ " }, { text: "мына жерде", href: "https://example.kz/a" }, { text: " және " }, { text: "осында", href: "/kk/tarih" },
    ]);
    expect(parseInline("[x](javascript:alert(1))").some((part) => part.href)).toBe(false);
    expect(parseInline("[x](//evil.example)").some((part) => part.href)).toBe(false);
  });
  it("галерея принимает только свои файлы", () => {
    expect(parseBody("![Подпись | Автор](/media/seed/a.webp)\n![](/media/seed/b.webp)")).toEqual([
      { type: "photos", photos: [{ path: "/media/seed/a.webp", caption: "Подпись", credit: "Автор" }, { path: "/media/seed/b.webp" }] },
    ]);
    expect(parseBody("![x](https://evil.example/a.png)")[0]?.type).toBe("paragraph");
  });
  it("HTML остаётся обычным текстом", () => {
    expect(parseBody("<script>alert(1)</script>")).toEqual([{ type: "paragraph", content: [{ text: "<script>alert(1)</script>" }] }]);
  });
});

describe("адрес страницы", () => {
  it("казахские буквы", () => {
    expect(slugify("Жаңа клуб ашылды: Қарағаш, Үшбиік!")).toBe("jana-klub-ashyldy-qaragash-ushbiik");
  });
  it("не длиннее 80 знаков и без дефиса на конце", () => {
    const slug = slugify("сөз ".repeat(60));
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith("-")).toBe(false);
  });
});
