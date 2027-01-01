import sharp from "sharp";
import { getArticle } from "@/server/articles";
import { mediaSegments, readMedia } from "@/server/media";
import { getLivePost } from "@/server/posts/posts";

export const dynamic = "force-dynamic";

/**
 * Картинка для превью ссылки в WhatsApp, Telegram и соцсетях: 1200×630, JPEG.
 * WebP с сайта понимают не все мессенджеры. Отдаём только то, что уже опубликовано.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  let cover: string | null | undefined;
  if (kind === "maqala" && /^[a-z0-9-]{1,90}$/.test(id)) cover = (await getArticle(id, "kk"))?.cover;
  if (kind === "jazba" && /^\d{1,9}$/.test(id)) cover = (await getLivePost(Number(id)))?.photos[0]?.path;
  const file = cover ? await readMedia(mediaSegments(cover)) : null;
  if (!file) return new Response("Not found", { status: 404 });
  const image = await sharp(file).resize({ width: 1200, height: 630, fit: "cover", position: sharp.strategy.attention }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" } });
}
