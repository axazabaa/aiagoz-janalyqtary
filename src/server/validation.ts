import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)
    .nullable()
    .default(null);

/** Разрешены только обычные веб-ссылки: "javascript:" и подобное не пройдёт. */
const webUrl = z
  .string()
  .trim()
  .max(500)
  .refine((value) => value === "" || /^https?:\/\/[^\s]+$/i.test(value), "Сілтеме https:// деп басталуы керек.")
  .transform((value) => value || null)
  .nullable()
  .default(null);

const mediaPath = z
  .string()
  .trim()
  .refine((value) => value === "" || /^\/media\/[\w./-]+$/.test(value) && !value.includes(".."), "Сурет жолы қате.")
  .transform((value) => value || null)
  .nullable()
  .default(null);

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Күнді таңдаңыз.");

export const articleInput = z
  .object({
    slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Мекенжайда тек латын әрпі, сан және дефис болады.").max(90),
    rubricId: z.coerce.number().int().positive("Айдарды таңдаңыз."),
    issueId: z.coerce.number().int().positive().nullable().default(null),
    titleKk: z.string().trim().min(5, "Тақырып тым қысқа.").max(200),
    titleRu: optionalText(200),
    leadKk: z.string().trim().max(400).default(""),
    leadRu: optionalText(400),
    bodyKk: z.string().trim().min(1, "Мақала мәтінін жазыңыз.").max(60_000),
    bodyRu: optionalText(60_000),
    author: optionalText(120),
    source: optionalText(200),
  sourceUrl: z
    .string()
    .trim()
    .max(500)
    .refine((value) => !value || /^https?:\/\/[^\s]+$/i.test(value), "Сілтеме https:// деп басталуы керек.")
    .transform((value) => value || null)
    .default(null),
    cover: mediaPath,
    captionKk: optionalText(300),
    captionRu: optionalText(300),
    coverFocus: z.string().trim().regex(/^\d{1,3}% \d{1,3}%$/).default("50% 35%"),
    isLead: z.boolean().default(false),
    isPinned: z.boolean().default(false),
  })
  .refine((value) => !value.titleRu || value.bodyRu, {
    path: ["bodyRu"],
    message: "Орысша тақырып бар, мәтінін де жазыңыз.",
  });
export type ArticleInput = z.output<typeof articleInput>;

const clock = /^([01]\d|2[0-3]):[0-5]\d$/;

export const placeInput = z.object({
  kind: z.enum(["food", "mosque"]),
  name: z.string().trim().min(2, "Атауын жазыңыз.").max(120),
  typeKk: optionalText(60),
  typeRu: optionalText(60),
  addressKk: z.string().trim().min(2, "Мекенжайын жазыңыз.").max(200),
  addressRu: z.string().trim().min(2, "Мекенжайын орысша жазыңыз.").max(200),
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
    advertiser: z.string().trim().min(2, "Жарнама берушіні жазыңыз.").max(160),
    titleKk: z.string().trim().min(3, "Жарнама тақырыбын жазыңыз.").max(120),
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
