import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { findMedia } from "@/server/media";

// Имя файла уникально, и содержимое под ним не меняется.
const CACHE = "public, max-age=31536000, immutable";

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const found = await findMedia((await params).path);
  if (!found) return new Response("Not found", { status: 404 });
  const headers = { "Content-Type": found.type, "Cache-Control": CACHE };
  if (found.type.startsWith("image/")) return new Response(new Uint8Array(await readFile(found.file)), { headers });

  // Видео отдаём частями: иначе Safari его не проигрывает, а перемотка не работает.
  const range = request.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
  const start = range ? Number(range[1]) : 0;
  const end = Math.min(range?.[2] ? Number(range[2]) : found.size - 1, found.size - 1);
  if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${found.size}` } });
  return new Response(Readable.toWeb(createReadStream(found.file, { start, end })) as ReadableStream, {
    status: range ? 206 : 200,
    headers: {
      ...headers,
      "Accept-Ranges": "bytes",
      "Content-Length": String(end - start + 1),
      ...(range ? { "Content-Range": `bytes ${start}-${end}/${found.size}` } : {}),
    },
  });
}
