import { DEMO, DEMO_FROM } from "./demo";
import type { Locale } from "./time";

/**
 * Адреса страниц объявления. В показательной версии отдельных страниц для новых объявлений нет,
 * поэтому номер передаётся в запросе, а страницу рисует браузер.
 */
export function postLinks(locale: Locale) {
  const cabinet = `/${locale}/kabinet`;
  const feed = `/${locale}/jazbalar`;
  return {
    cabinet,
    mine: (number: number) => (DEMO ? `${cabinet}?jazba=${number}` : `${cabinet}/${number}`),
    edit: (number: number) => (DEMO ? `${cabinet}?tuzetu=${number}` : `${cabinet}/${number}/tuzetu`),
    order: (id: string) => (DEMO ? `${cabinet}?tolem=${id}` : `/${locale}/tolem/${id}`),
    open: (number: number) => (DEMO && number > DEMO_FROM ? `${feed}?jazba=${number}` : `${feed}/${number}`),
  };
}

export const deskPostLink = (number: number): string =>
  DEMO && number > DEMO_FROM ? `/redaksia/jazbalar?jazba=${number}` : `/redaksia/jazbalar/${number}`;
