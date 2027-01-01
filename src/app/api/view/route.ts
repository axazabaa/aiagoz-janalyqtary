import { limited } from "@/server/limits";
import { countView } from "@/server/posts/posts";
import { clientIp } from "@/server/request";
import { countArticleView, countVisit } from "@/server/stats";

export const dynamic = "force-dynamic";

const MAX_NUMBER = 2_000_000_000;

/** Открытый экран, просмотр статьи или объявления. Статья и объявление – один раз в час с одного адреса. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { page?: unknown; post?: unknown; article?: unknown } | null;
  if (!body || typeof body !== "object") return new Response(null, { status: 400 });
  const { page, post, article } = body;
  const ip = await clientIp();
  // Потолок на один адрес: накрутка счётчика не должна забивать базу.
  if (await limited(`beacon:${ip}`, 600, 60)) return new Response(null, { status: 204 });

  if (page === true) await countVisit(ip, request.headers.get("user-agent") ?? "");
  if (typeof post === "number" && Number.isInteger(post) && post > 0 && post < MAX_NUMBER && !(await limited(`view:${post}:${ip}`, 1, 60))) {
    await countView(post);
  }
  if (typeof article === "string" && /^[a-z0-9-]{1,90}$/.test(article) && !(await limited(`view:${article}:${ip}`, 1, 60))) {
    await countArticleView(article);
  }
  return new Response(null, { status: 204 });
}
