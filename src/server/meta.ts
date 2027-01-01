import type { Metadata } from "next";
import { getDictionary } from "@/i18n/dictionary";
import { DEMO } from "@/lib/demo";
import type { Locale } from "@/lib/time";

type Page = {
  title?: string;
  description?: string;
  /** Картинка для WhatsApp, Telegram и других: адрес внутри сайта. */
  image?: string;
  article?: { publishedAt: Date; updatedAt: Date; rubric: string };
  /** Страница не для поисковиков. */
  hidden?: boolean;
};

const COVER = "/brand/og.jpg";

/**
 * Заголовок, описание, превью ссылки и адрес той же страницы на втором языке.
 * path – адрес без языка: "/maqala/abc", у главной пустая строка.
 */
export function pageMeta(locale: Locale, path: string, page: Page = {}): Metadata {
  const d = getDictionary(locale);
  const title = page.title ?? `${d.siteName}. ${d.tagline}`;
  const description = page.description || d.description;
  const url = `/${locale}${path}`;
  // Готовые страницы отдают картинку файлом, а тип файла хостинг узнаёт по окончанию.
  const images = [{ url: page.image ? `${page.image}${DEMO ? ".jpg" : ""}` : COVER, width: 1200, height: 630 }];
  return {
    ...(page.title ? { title: page.title } : {}),
    description,
    alternates: {
      canonical: url,
      languages: { kk: `/kk${path}`, ru: `/ru${path}`, "x-default": `/kk${path}` },
      types: { "application/rss+xml": [{ url: `/${locale}/rss.xml`, title: d.siteName }] },
    },
    openGraph: {
      title,
      description,
      url,
      siteName: d.siteName,
      locale: locale === "ru" ? "ru_KZ" : "kk_KZ",
      images,
      ...(page.article
        ? { type: "article", publishedTime: page.article.publishedAt.toISOString(), modifiedTime: page.article.updatedAt.toISOString(), section: page.article.rubric }
        : { type: "website" }),
    },
    twitter: { card: "summary_large_image", title, description, images: images.map((image) => image.url) },
    ...(page.hidden || DEMO ? { robots: { index: false } } : {}),
  };
}
