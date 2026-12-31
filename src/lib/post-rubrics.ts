import type { Locale } from "./time";

export type PostRubric = {
  slug: "satu" | "qyzmet" | "jumys" | "habar" | "quttyq" | "jerles";
  kk: string;
  ru: string;
  /** Нужна ли цена: у работы это зарплата. */
  price: boolean;
  /** Письма земляков бесплатны: из-за границы казахстанский QR не оплатить. */
  free?: { hours: number };
};

export const POST_RUBRICS: PostRubric[] = [
  { slug: "satu", kk: "Сату", ru: "Продажа", price: true },
  { slug: "qyzmet", kk: "Қызмет", ru: "Услуги", price: true },
  { slug: "jumys", kk: "Жұмыс", ru: "Работа", price: true },
  { slug: "habar", kk: "Хабар", ru: "Сообщения", price: false },
  { slug: "quttyq", kk: "Құттықтау", ru: "Поздравления", price: false },
  { slug: "jerles", kk: "Жерлестер", ru: "Земляки", price: false, free: { hours: 24 * 30 } },
];

export type PostRubricSlug = PostRubric["slug"];

export const findPostRubric = (slug: string): PostRubric | undefined =>
  POST_RUBRICS.find((rubric) => rubric.slug === slug);

export const postRubricName = (slug: string, locale: Locale): string =>
  findPostRubric(slug)?.[locale] ?? slug;

export function formatPrice(
  post: { rubric: string; price: number | null; priceNote: string | null },
  locale: Locale,
): string | null {
  if (post.price !== null) {
    const sum = `${post.price.toLocaleString("ru-RU").replace(/\s/g, "\u00a0")}\u00a0${locale === "kk" ? "теңге" : "тенге"}`;
    return sum;
  }
  if (post.priceNote === "negotiable") return locale === "kk" ? "Келісім бойынша" : "Договорная";
  if (post.priceNote === "free") return locale === "kk" ? "Тегін" : "Бесплатно";
  return null;
}
