/** Адрес сайта без косой черты в конце. Нужен банку, поисковикам и превью ссылок в мессенджерах. */
export const siteUrl = (): string => (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
