import type { Letter, Order, Post, PostCheck, PostMessage, PostPhoto, postReports, Reader } from "@/server/db/schema-posts";
import { example } from "./example";

/* «База» показательной версии. Лежит в браузере посетителя и никуда не уходит. */

export type Data = {
  readers: Reader[];
  /** Кто вошёл в кабинет. */
  me: string | null;
  code: string | null;
  posts: Post[];
  photos: PostPhoto[];
  messages: PostMessage[];
  checks: PostCheck[];
  orders: Order[];
  letters: Letter[];
  reports: (typeof postReports.$inferSelect)[];
  /** false – редактор убрал образцы из ленты. */
  samples: boolean;
  lastNumber: number;
  lastId: number;
};

export const readerOf = (from: Data): Reader | null => from.readers.find((reader) => reader.id === from.me) ?? null;

const KEY = "aiagoz-korsetu-1";
let data: Data | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

/** В JSON даты становятся строками. Все такие поля называются …At. */
const revive = (key: string, value: unknown) => (typeof value === "string" && key.endsWith("At") ? new Date(value) : value);

export function read(): Data {
  if (!data) {
    try {
      const saved = localStorage.getItem(KEY);
      data = saved ? (JSON.parse(saved, revive) as Data) : null;
    } catch {
      data = null;
    }
    data ??= example();
  }
  return data;
}

function write(draft: Data): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

/** Меняет копию и сохраняет её целиком: половины изменения на экране не бывает. */
export function change<T>(edit: (draft: Data) => T): T {
  const draft = structuredClone(read());
  const result = edit(draft);
  if (!write(draft)) {
    // Место в браузере кончилось, почти всё занимают снимки. Оставляем их только у последнего объявления.
    const last = draft.posts.at(-1)?.id;
    draft.photos = draft.photos.filter((photo) => !photo.path.startsWith("data:") || photo.postId === last);
    write(draft);
  }
  data = draft;
  tell();
  return result;
}

export function reset(): void {
  localStorage.removeItem(KEY);
  data = null;
  tell();
}

/** Кабинет и панель можно открыть в двух вкладках: изменения в одной сразу видны в другой. */
export function subscribe(listener: () => void): () => void {
  const other = (event: StorageEvent) => {
    if (event.key !== KEY && event.key !== null) return;
    data = null;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", other);
  };
}
