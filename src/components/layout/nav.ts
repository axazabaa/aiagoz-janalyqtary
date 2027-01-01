import type { Dictionary } from "@/i18n/dictionary";
import { getPostText } from "@/i18n/posts";
import type { Rubric } from "@/server/db/schema";
import type { Locale } from "@/lib/time";

export type NavItem = { href: string; label: string };

export const rubricLinks = (rubrics: Rubric[], locale: Locale): NavItem[] =>
  rubrics.map((rubric) => ({
    href: `/${locale}/janalyq/${rubric.slug}`,
    label: locale === "ru" ? rubric.nameRu : rubric.nameKk,
  }));

export const readerLinks = (d: Dictionary, locale: Locale): NavItem[] => [
  { href: `/${locale}/jazbalar`, label: getPostText(locale).feedTitle },
  { href: `/${locale}/jerlester`, label: getPostText(locale).jerlesTitle },
  { href: `/${locale}/anyqtamalyq`, label: d.directory },
  { href: `/${locale}/nomir`, label: d.issues },
  { href: `/${locale}/tarih`, label: d.history },
  { href: `/${locale}/qyzmetter`, label: d.services },
  { href: `/${locale}/hat`, label: getPostText(locale).letterTitle },
];
