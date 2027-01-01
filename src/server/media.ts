import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

/* turbopackIgnore: папка с фото живёт отдельно от кода и в сборку попадать не должна. */
export const STORAGE_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR || "storage");

export const MAX_BYTES = 8 * 1024 * 1024;
export const MAX_VIDEO = 60 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const SERVED: Record<string, string> = { ".webp": "image/webp", ".mp4": "video/mp4", ".webm": "video/webm" };

export class MediaError extends Error {}

async function newFile(extension: string): Promise<{ file: string; url: string }> {
  const folder = new Date().toISOString().slice(0, 7);
  const name = `${randomUUID()}.${extension}`;
  const target = path.join(/*turbopackIgnore: true*/ STORAGE_DIR, folder);
  await mkdir(target, { recursive: true });
  return { file: path.join(/*turbopackIgnore: true*/ target, name), url: `/media/${folder}/${name}` };
}

/**
 * Снимок всегда пересохраняется: так проверяется, что это действительно картинка,
 * и из неё пропадают координаты съёмки и данные телефона.
 */
export async function saveImage(file: File): Promise<string> {
  if (!TYPES.has(file.type)) throw new MediaError("JPG, PNG, WebP немесе AVIF сурет жүктеңіз.");
  if (file.size > MAX_BYTES) throw new MediaError("Сурет 8 МБ-тан аспауы керек.");

  let image: Buffer;
  try {
    image = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new MediaError("Бұл файлды сурет ретінде ашу мүмкін болмады.");
  }
  const { file: target, url } = await newFile("webp");
  await writeFile(target, image);
  return url;
}

/** Тип видео определяем по первым байтам, а не по имени файла. */
export function videoType(head: Uint8Array): "mp4" | "webm" | null {
  if (head.length < 12) return null;
  if (String.fromCharCode(...head.slice(4, 8)) === "ftyp") return "mp4";
  return head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3 ? "webm" : null;
}

/** Видео пишется на диск частями и не держится в памяти целиком. */
export async function saveVideo(body: ReadableStream<Uint8Array>): Promise<string> {
  const reader = body.getReader();
  const first = await reader.read();
  const type = first.value ? videoType(first.value) : null;
  if (!type || !first.value) {
    await reader.cancel();
    throw new MediaError("type");
  }
  const { file, url } = await newFile(type);
  const output = createWriteStream(file);
  const write = (chunk: Uint8Array) =>
    new Promise<void>((resolve, reject) => output.write(chunk, (error) => (error ? reject(error) : resolve())));
  let size = 0;
  try {
    for (let chunk: Uint8Array | undefined = first.value; chunk; chunk = (await reader.read()).value) {
      size += chunk.length;
      if (size > MAX_VIDEO) throw new MediaError("size");
      await write(chunk);
    }
    await new Promise<void>((resolve, reject) => output.end((error?: Error | null) => (error ? reject(error) : resolve())));
  } catch (error) {
    output.destroy();
    await reader.cancel().catch(() => {});
    await rm(file, { force: true });
    throw error;
  }
  return url;
}

/** Путь к файлу внутри хранилища. Выйти за его пределы нельзя, чужие расширения не отдаются. */
export async function findMedia(segments: string[]): Promise<{ file: string; type: string; size: number } | null> {
  const file = path.resolve(/*turbopackIgnore: true*/ STORAGE_DIR, ...segments);
  const type = SERVED[path.extname(file)];
  if (!file.startsWith(STORAGE_DIR + path.sep) || !type) return null;
  try {
    const info = await stat(file);
    return info.isFile() ? { file, type, size: info.size } : null;
  } catch {
    return null;
  }
}

/** "/media/2027-01/a.webp" → ["2027-01", "a.webp"] */
export const mediaSegments = (url: string): string[] => url.replace(/^\/media\//, "").split("/");

/** Стирает загруженные файлы. Снимки из начального набора общие, их не трогаем. */
export async function removeMedia(urls: string[]): Promise<void> {
  for (const url of new Set(urls)) {
    const segments = mediaSegments(url);
    if (segments[0] === "seed") continue;
    const found = await findMedia(segments);
    if (found) await rm(found.file, { force: true });
  }
}

/**
 * Next.js держит уменьшенные копии снимков у себя. Когда человек просит стереть его данные,
 * стереть нужно и их. По имени копию не найти, поэтому очищаем всё: нужное создастся заново.
 */
export async function forgetResized(): Promise<void> {
  for (const folder of [[".next", "cache", "images"], [".next", "dev", "cache", "images"]]) {
    await rm(path.join(/*turbopackIgnore: true*/ process.cwd(), ...folder), { recursive: true, force: true }).catch(() => {});
  }
}

export async function readMedia(segments: string[]): Promise<Buffer | null> {
  const found = await findMedia(segments);
  return found?.type === "image/webp" ? readFile(found.file) : null;
}
