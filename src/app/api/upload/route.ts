import { getDb } from "@/server/db/client";
import { uploads } from "@/server/db/schema-posts";
import { limited } from "@/server/limits";
import { MAX_BYTES, MAX_VIDEO, MediaError, saveImage, saveVideo } from "@/server/media";
import { getReader } from "@/server/reader/session";

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Фото – обычной формой, видео – телом запроса. Файл записывается за вошедшим читателем. */
export async function POST(request: Request) {
  // Запрос с чужого сайта браузер помечает сам: такие не принимаем.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return fail("origin", 403);
  const reader = await getReader();
  if (!reader) return fail("login", 401);

  const video = new URL(request.url).searchParams.get("kind") === "video";
  // Размер смотрим до чтения: огромный файл не должен попасть в память. Запас – на обёртку формы.
  const size = Number(request.headers.get("content-length"));
  if (!size) return fail("empty", 411);
  if (size > (video ? MAX_VIDEO : MAX_BYTES) + 64 * 1024) return fail("size", 413);
  if (await limited(`${video ? "video" : "upload"}:${reader.id}`, video ? 6 : 60, 60)) return fail("limit", 429);

  try {
    let path: string;
    if (video) {
      if (!request.body) return fail("empty", 400);
      path = await saveVideo(request.body);
    } else {
      const file = (await request.formData()).get("file");
      if (!(file instanceof File)) return fail("empty", 400);
      path = await saveImage(file);
    }
    const db = await getDb();
    await db.insert(uploads).values({ path, readerId: reader.id, kind: video ? "video" : "photo" });
    return Response.json({ path });
  } catch (error) {
    if (error instanceof MediaError) return fail("file", 400);
    throw error;
  }
}
