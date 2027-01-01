import type { MetadataRoute } from "next";
import { LOCALES } from "@/lib/time";
import { listArticleAddresses, listIssues, listRubrics } from "@/server/articles";
import { siteUrl } from "@/server/site";

export const dynamic = "force-dynamic";

/** Карта сайта для Google и Яндекса. Каждая страница указана на двух языках. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [articles, rubrics, issues] = await Promise.all([listArticleAddresses(), listRubrics(), listIssues()]);
  const base = siteUrl();
  const entry = (path: string, extra: Omit<MetadataRoute.Sitemap[number], "url" | "alternates"> = {}) =>
    LOCALES.map((locale) => ({
      url: `${base}/${locale}${path}`,
      alternates: { languages: { kk: `${base}/kk${path}`, ru: `${base}/ru${path}` } },
      ...extra,
    }));
  return [
    ...entry("", { changeFrequency: "hourly", priority: 1 }),
    ...entry("/janalyq", { changeFrequency: "hourly", priority: 0.9 }),
    ...entry("/anyqtamalyq", { changeFrequency: "daily", priority: 0.8 }),
    ...entry("/jazbalar", { changeFrequency: "hourly", priority: 0.8 }),
    ...["/jerlester", "/tarih", "/nomir", "/qyzmetter", "/hat", "/ereje"].flatMap((path) => entry(path, { changeFrequency: "monthly", priority: 0.4 })),
    ...rubrics.flatMap((rubric) => entry(`/janalyq/${rubric.slug}`, { changeFrequency: "daily", priority: 0.6 })),
    ...issues.flatMap((issue) => entry(`/nomir/${issue.totalNumber}`, { lastModified: issue.publishedOn, priority: 0.5 })),
    ...articles.flatMap((article) => entry(`/maqala/${article.slug}`, { lastModified: article.updatedAt, priority: 0.7 })),
  ];
}
