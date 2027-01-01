/**
 * Простая разметка для редакции. Она превращается в данные, а не в HTML,
 * поэтому вставить в статью чужой скрипт невозможно.
 *
 *   пустая строка   – новый абзац
 *   ## Текст        – подзаголовок
 *   > Текст         – цитата; строка «— Имя» после неё – кто сказал
 *   - Текст         – пункт списка
 *   | а | б |       – строка таблицы, первая строка – шапка
 *   **текст**       – выделение
 *   [текст](https://…) – ссылка, только http(s) или своя страница /kk/…
 *   ![подпись | автор снимка](/media/…) – снимок; несколько строк подряд – галерея
 */
export type Inline = { text: string; strong?: true; href?: string };
export type Block =
  | { type: "paragraph"; content: Inline[] }
  | { type: "heading"; text: string }
  | { type: "quote"; content: Inline[]; by?: string }
  | { type: "list"; items: Inline[][] }
  | { type: "table"; head: string[]; rows: string[][] }
  | { type: "photos"; photos: { path: string; caption?: string; credit?: string }[] };

/** Только свои файлы: чужой адрес в снимок не подставить. */
const PHOTO = /^!\[([^\]]*)\]\((\/media\/[\w./-]+)\)$/;

const LINK = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/(?:kk|ru)(?:\/[^\s)]*)?)\)$/;

export function parseInline(text: string): Inline[] {
  return text
    .split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^\s)]+\))/)
    .filter(Boolean)
    .map((part) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return { text: part.slice(2, -2), strong: true as const };
      const link = LINK.exec(part);
      return link?.[1] && link[2] ? { text: link[1], href: link[2] } : { text: part };
    });
}

const cells = (line: string) =>
  line
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());

export function parseBody(source: string): Block[] {
  const chunks = source.replace(/\r\n?/g, "\n").split(/\n{2,}/);
  const blocks: Block[] = [];

  for (const chunk of chunks) {
    const lines = chunk.split("\n").map((line) => line.trim()).filter(Boolean);
    const first = lines[0];
    if (!first) continue;

    const photos = lines.map((line) => PHOTO.exec(line));
    if (photos.every(Boolean)) {
      blocks.push({
        type: "photos",
        photos: photos.map((match) => {
          const [caption, credit] = (match?.[1] ?? "").split("|").map((part) => part.trim());
          return { path: match?.[2] ?? "", ...(caption ? { caption } : {}), ...(credit ? { credit } : {}) };
        }),
      });
    } else if (first.startsWith("## ")) {
      blocks.push({ type: "heading", text: first.slice(3).trim() });
      const rest = lines.slice(1).join(" ");
      if (rest) blocks.push({ type: "paragraph", content: parseInline(rest) });
    } else if (first.startsWith("> ")) {
      const by = lines.find((line) => /^[—–] /.test(line))?.slice(2).trim();
      const text = lines
        .filter((line) => !/^[—–] /.test(line))
        .map((line) => line.replace(/^>\s?/, ""))
        .join(" ");
      blocks.push({ type: "quote", content: parseInline(text), ...(by ? { by } : {}) });
    } else if (lines.every((line) => line.startsWith("- "))) {
      blocks.push({ type: "list", items: lines.map((line) => parseInline(line.slice(2).trim())) });
    } else if (lines.length > 1 && lines.every((line) => line.startsWith("|"))) {
      const [head = [], ...rows] = lines.map(cells);
      blocks.push({ type: "table", head, rows });
    } else {
      blocks.push({ type: "paragraph", content: parseInline(lines.join(" ")) });
    }
  }
  return blocks;
}

export function readingMinutes(source: string): number {
  const words = source.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 170));
}
