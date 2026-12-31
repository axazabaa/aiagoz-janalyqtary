import { z } from "zod";
import { normalizePhone } from "@/lib/phone";
import { POST_RUBRICS, type PostRubricSlug } from "@/lib/post-rubrics";

export const MAX_PHOTOS = 5;

/** Ключи ошибок переводит форма: одно и то же правило видно на двух языках. */
export type PostErrorKey = "rubric" | "title" | "text" | "price" | "contactName" | "contactPhone" | "sourceUrl" | "photos" | "place";

const slugs = POST_RUBRICS.map((rubric) => rubric.slug) as [PostRubricSlug, ...PostRubricSlug[]];
const mediaPath = (ext: string) => new RegExp(`^/media/[\\w-]+/[\\w-]+\\.${ext}$`);

export const postInput = z
  .object({
    rubric: z.enum(slugs),
    title: z.string().trim().min(5).max(90),
    text: z.string().trim().min(10).max(3000),
    priceKind: z.enum(["fixed", "negotiable", "free", "none"]).default("none"),
    price: z
      .string()
      .trim()
      .transform((value) => value.replace(/[\s.,]/g, ""))
      .refine((value) => value === "" || /^\d{1,10}$/.test(value))
      .transform((value) => (value === "" ? null : Number(value)))
      .refine((value) => value === null || value <= 2_000_000_000)
      .default(null),
    place: z.string().trim().max(80).transform((value) => value || null).default(null),
    contactName: z.string().trim().min(2).max(60),
    contactPhone: z.string().transform((value, context) => {
      const phone = normalizePhone(value);
      if (!phone) context.addIssue({ code: "custom", message: "phone" });
      return phone ?? "";
    }),
    sourceUrl: z
      .string()
      .trim()
      .max(500)
      .refine((value) => value === "" || /^https?:\/\/[^\s]+\.[^\s]+$/i.test(value))
      .transform((value) => value || null)
      .default(null),
    photos: z.array(z.string().regex(mediaPath("webp"))).max(MAX_PHOTOS).default([]),
    video: z.string().regex(mediaPath("(mp4|webm)")).nullable().default(null),
  })
  .transform(({ priceKind, price, ...rest }) => {
    const wantsPrice = POST_RUBRICS.find((rubric) => rubric.slug === rest.rubric)?.price;
    return {
      ...rest,
      // Видео принимаем только в разделе земляков.
      video: rest.rubric === "jerles" ? rest.video : null,
      price: wantsPrice && priceKind === "fixed" ? price : null,
      priceNote: wantsPrice && (priceKind === "negotiable" || priceKind === "free") ? priceKind : null,
    };
  });
export type PostInput = z.output<typeof postInput>;
