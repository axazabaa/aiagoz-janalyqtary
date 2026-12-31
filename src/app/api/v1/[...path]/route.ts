import { getPrayerDay } from "@/lib/prayer";
import { isLocale, localNow } from "@/lib/time";
import { getArticle, listArticles } from "@/server/articles";
import { listPlaces, listServices } from "@/server/directory";

/**
 * Публичный API только для чтения: будущее приложение, Telegram-бот, виджеты.
 *
 *   GET /api/v1/articles?lang=kk&rubric=sport&q=дзюдо&page=1
 *   GET /api/v1/articles/{slug}?lang=ru
 *   GET /api/v1/places?kind=food
 *   GET /api/v1/services
 *   GET /api/v1/prayer-times?date=2027-01-01
 */

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: status === 200 ? { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } : {},
  });
const fail = (status: number, message: string) => json({ error: message }, status);

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const query = new URL(request.url).searchParams;
  const lang = query.get("lang") ?? "kk";
  if (!isLocale(lang)) return fail(400, "lang: kk немесе ru");

  const [resource, id, ...extra] = path;
  if (extra.length) return fail(404, "Табылмады");

  if (resource === "articles" && id) {
    const article = await getArticle(id, lang);
    if (!article) return fail(404, "Мақала табылмады");
    const { id: _internal, ...open } = article;
    return json(open);
  }
  if (id) return fail(404, "Табылмады");

  switch (resource) {
    case "articles": {
      const page = Number(query.get("page") ?? 1);
      if (!Number.isInteger(page) || page < 1 || page > 500) return fail(400, "page: 1–500");
      const items = await listArticles(lang, {
        rubric: query.get("rubric") ?? undefined,
        query: query.get("q") ?? undefined,
        limit: PAGE_SIZE + 1,
        offset: (page - 1) * PAGE_SIZE,
      });
      return json({ page, hasMore: items.length > PAGE_SIZE, items: items.slice(0, PAGE_SIZE) });
    }
    case "places": {
      const kind = query.get("kind");
      if (kind && kind !== "food" && kind !== "mosque") return fail(400, "kind: food немесе mosque");
      return json({ items: await listPlaces((kind as "food" | "mosque" | null) ?? undefined) });
    }
    case "services":
      return json({ items: await listServices() });
    case "prayer-times": {
      const day = getPrayerDay(query.get("date") ?? localNow(new Date()).date);
      return day ? json({ city: "Аягөз", source: "muftyat.kz", ...day }) : fail(404, "Бұл күнге кесте жоқ");
    }
    default:
      return fail(404, "Табылмады");
  }
}
