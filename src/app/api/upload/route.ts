import { getDb } from "@/server/db/client";
import { uploads } from "@/server/db/schema-posts";
import { limited } from "@/server/limits";
import { MediaError, saveImage, saveVideo } from "@/server/media";
import { getReader } from "@/server/reader/session";

export const dynamic = "force-dynamic";

/** Фото – обычной формой, видео – телом запроса. Файл записывается за вошедшим читателем. */
export async function POST(request: Request) {
  // Запрос с чужого сайта браузер помечает сам: такие не принимаем.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return Response.json({ error: "origin" }, { status: 403 });
  const reader = await getReader();
  if (!reader) return Response.json({ error: "login" }, { status: 401 });
  if (await limited(`upload:${reader.id}`, 60, 60)) return Response.json({ error: "limit" }, { status: 429 });

  const video = new URL(request.url).searchParams.get("kind") === "video";
  try {
    let path: string;
    if (video) {
      if (!request.body) return Response.json({ error: "empty" }, { status: 400 });
      path = await saveVideo(request.body);
    } else {
      const file = (await request.formData()).get("file");
      if (!(file instanceof File)) return Response.json({ error: "empty" }, { status: 400 });
      path = await saveImage(file);
    }
    const db = await getDb();
    await db.insert(uploads).values({ path, readerId: reader.id, kind: video ? "video" : "photo" });
    return Response.json({ path });
  } catch (error) {
    if (error instanceof MediaError) return Response.json({ error: "file" }, { status: 400 });
    throw error;
  }
}
