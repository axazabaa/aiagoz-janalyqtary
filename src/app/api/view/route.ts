import { countArticleView } from "@/server/letters";
import { limited } from "@/server/limits";
import { countView } from "@/server/posts/posts";
import { clientIp } from "@/server/reader/session";

export const dynamic = "force-dynamic";

/** Просмотр считается один раз в час с одного адреса. */
export async function POST(request: Request) {
  const { post, article } = (await request.json().catch(() => ({}))) as { post?: unknown; article?: unknown };
  const ip = await clientIp();
  if (Number.isInteger(post) && !(await limited(`view:${post}:${ip}`, 1, 60))) await countView(post as number);
  if (typeof article === "string" && /^[a-z0-9-]{1,90}$/.test(article) && !(await limited(`view:${article}:${ip}`, 1, 60))) {
    await countArticleView(article);
  }
  return new Response(null, { status: 204 });
}
