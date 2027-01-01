import { BASE } from "@/lib/demo";

/* На готовых страницах параметры адреса никто не читает, поэтому у каждой такой страницы свой адрес. */

/** Эти страницы разбирают параметры сами, в браузере. */
const LIVE = /^\/(?:(?:kk|ru)\/(?:jazbalar|jazba-beru|kabinet|izdeu|anyqtamalyq|hat)|redaksia\/(?:jazbalar|tolemder|hattar))$/;

/** "/kk/janalyq?bet=2" → "/aiagoz-janalyqtary/kk/janalyq/bet-2". Обратно переводит scripts/demo.mjs. */
export function staticAddress(href: string): string {
  if (!href.startsWith("/")) return href;
  const [, path = "", search = "", hash = ""] = href.match(/^([^?#]*)(?:\?([^#]*))?(#.*)?$/) ?? [];
  if (!search || LIVE.test(path)) return BASE + href;
  const parts = [...new URLSearchParams(search)].filter(([, value]) => value).map(([key, value]) => `${key}-${value}`);
  return `${BASE}${path}${parts.length ? `/${parts.join("_")}` : ""}${hash}`;
}
