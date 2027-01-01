import type { MetadataRoute } from "next";
import { LOCALES } from "@/lib/time";
import { siteUrl } from "@/server/site";

export const dynamic = "force-dynamic";

/** Пробный сайт поисковикам не показываем: иначе в Google попадёт он, а не настоящий. */
export default function robots(): MetadataRoute.Robots {
  const ready = process.env.NODE_ENV === "production" && Boolean(process.env.SITE_URL) && process.env.ALLOW_TEST_MODE !== "1";
  if (!ready) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/redaksia", "/api/", ...LOCALES.flatMap((locale) => [`/${locale}/kabinet`, `/${locale}/tolem`, `/${locale}/jazba-beru`, `/${locale}/izdeu`])] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
