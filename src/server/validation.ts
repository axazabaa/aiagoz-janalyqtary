import { z } from "zod";
import { fromLocal } from "@/lib/time";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Ең көбі ${max} таңба.`)
    .transform((value) => value || null)
    .nullable()
    .default(null);

/** Разрешены только обычные веб-ссылки: "javascript:" и подобное не пройдёт. */
const webUrl = z
  .string()
  .trim()
  .max(500, "Сілтеме тым ұзын.")
  .refine((value) => value === "" || /^https?:\/\/[^\s]+$/i.test(value), "Сілтеме https:// деп басталуы керек.")
  .transform((value) => value || null)
  .nullable()
  .default(null);

const mediaPath = z
  .string()
  .trim()
  .refine((value) => value === "" || (/^\/media\/[\w./-]+$/.test(value) && !value.includes("..")), "Сурет жолы қате.")
  .transform((value) => value || null)
  .nullable()
  .default(null);

/** 31 февраля по виду похоже на дату, но база его не примет. */
const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
const day = z.string().refine(isDay, "Күнді таңдаңыз.");

/** Дата и время выхода по часам Аягоза, как их вводит редактор: 2027-01-05T09:00. */
const localMoment = z
  .string()
  .trim()
  .refine((value) => value === "" || (/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(value) && isDay(value.slice(0, 10))), "Күні мен уақытын таңдаңыз.")
  .transform((value) => (value ? fromLocal(value) : null))
  .nullable()
  .default(null);

export const articleInput = z
  .object({
    slug: z
      .string()
      .trim()
      .min(1, "Мекенжайын латын әрпімен жазыңыз.")
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Мекенжайда тек латын әрпі, сан және дефис болады.")
      .max(90, "Мекенжай тым ұзын."),
    rubricId: z.coerce.number().int().positive("Айдарды таңдаңыз."),
    issueId: z.coerce.number().int().positive().nullable().default(null),
    titleKk: z.string().trim().min(5, "Тақырып тым қысқа.").max(200, "Тақырып 200 таңбадан аспасын."),
    titleRu: optionalText(200),
    leadKk: z.string().trim().max(400, "Ең көбі 400 таңба.").default(""),
    leadRu: optionalText(400),
    bodyKk: z.string().trim().min(1, "Мақала мәтінін жазыңыз.").max(60_000, "Мәтін тым ұзын."),
    bodyRu: optionalText(60_000),
    author: optionalText(120),
    source: optionalText(200),
    sourceUrl: webUrl,
    cover: mediaPath,
    captionKk: optionalText(300),
    captionRu: optionalText(300),
    coverFocus: z.string().trim().regex(/^\d{1,3}% \d{1,3}%$/).default("50% 35%"),
    isLead: z.boolean().default(false),
    isPinned: z.boolean().default(false),
    /** Пусто – выйдет сразу, как нажмут «опубликовать». */
    publishAt: localMoment,
  })
  .refine((value) => !value.titleRu || value.bodyRu, {
    path: ["bodyRu"],
    message: "Орысша тақырып бар, мәтінін де жазыңыз.",
  })
  .refine((value) => !value.bodyRu || value.titleRu, {
    path: ["titleRu"],
    message: "Орысша мәтін бар, тақырыбын да жазыңыз.",
  });
export type ArticleInput = z.output<typeof articleInput>;

export const issueInput = z.object({
  number: z.coerce.number("Нөмірін санмен жазыңыз.").int("Нөмірін санмен жазыңыз.").min(1, "Нөмірін санмен жазыңыз.").max(200, "Бұл жылдағы нөмір емес сияқты."),
  totalNumber: z.coerce.number("Жалпы нөмірін санмен жазыңыз.").int("Жалпы нөмірін санмен жазыңыз.").min(1, "Жалпы нөмірін санмен жазыңыз.").max(999_999, "Жалпы нөмірі тым үлкен."),
  publishedOn: day,
  cover: mediaPath,
});
export type IssueInput = z.output<typeof issueInput>;

const clock = /^([01]\d|2[0-3]):[0-5]\d$/;

export const placeInput = z.object({
  kind: z.enum(["food", "mosque"]),
  name: z.string().trim().min(2, "Атауын жазыңыз.").max(120, "Атауы тым ұзын."),
  typeKk: optionalText(60),
  typeRu: optionalText(60),
  addressKk: z.string().trim().min(2, "Мекенжайын жазыңыз.").max(200, "Мекенжайы тым ұзын."),
  addressRu: z.string().trim().min(2, "Мекенжайын орысша жазыңыз.").max(200, "Мекенжайы тым ұзын."),
  phone: z
    .string()
    .trim()
    .refine((value) => value === "" || /^\+?[\d ()-]{5,20}$/.test(value), "Телефон нөмірі қате.")
    .transform((value) => value || null)
    .nullable()
    .default(null),
  opens: z.string().trim().refine((value) => value === "" || clock.test(value), "Уақыт 09:00 түрінде жазылады.").default(""),
  closes: z.string().trim().refine((value) => value === "" || clock.test(value), "Уақыт 22:00 түрінде жазылады.").default(""),
  always: z.boolean().default(false),
  isActive: z.boolean().default(false),
});
export type PlaceInput = z.output<typeof placeInput>;

export const adInput = z
  .object({
    slot: z.enum(["home_wide", "home_side", "article"]),
    advertiser: z.string().trim().min(2, "Жарнама берушіні жазыңыз.").max(160, "Атауы тым ұзын."),
    titleKk: z.string().trim().min(3, "Жарнама тақырыбын жазыңыз.").max(120, "Ең көбі 120 таңба."),
    titleRu: optionalText(120),
    textKk: optionalText(300),
    textRu: optionalText(300),
    image: mediaPath,
    url: webUrl,
    startsOn: day,
    endsOn: day,
    isActive: z.boolean().default(false),
  })
  .refine((value) => value.endsOn >= value.startsOn, {
    path: ["endsOn"],
    message: "Аяқталу күні басталу күнінен ерте болмауы керек.",
  });
export type AdInput = z.output<typeof adInput>;

export const signInInput = z.object({
  email: z.string().trim().toLowerCase().max(200),
  password: z.string().min(1).max(200),
});

export const staffInput = z.object({
  name: z.string().trim().min(2, "Аты-жөнін жазыңыз.").max(80, "Аты тым ұзын."),
  email: z.string().trim().toLowerCase().pipe(z.email("Пошта мекенжайын тексеріңіз.").max(200)),
  role: z.enum(["author", "editor", "admin"]),
});
export type StaffInput = z.output<typeof staffInput>;

export const passwordInput = z
  .object({
    current: z.string().min(1, "Қазіргі құпиясөзді жазыңыз.").max(200),
    next: z.string().min(10, "Кемінде 10 таңба болсын.").max(200),
    again: z.string(),
  })
  .refine((value) => value.next === value.again, { path: ["again"], message: "Екі құпиясөз бірдей емес." });
