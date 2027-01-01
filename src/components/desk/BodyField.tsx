"use client";

import { type ChangeEvent, type KeyboardEvent, useRef, useState } from "react";
import { type FormState, uploadPhotoAction } from "@/app/(desk)/redaksia/actions";
import { asset } from "@/lib/demo";
import { Field } from "./fields";

const WORDS = {
  kk: {
    bold: "Қалың", heading: "Ішкі тақырып", list: "Тізім", quote: "Дәйексөз", link: "Сілтеме", photo: "Сурет қосу",
    loading: "Жүктеліп жатыр…", sample: "мәтін", askLink: "Сілтемені қойыңыз: https://…",
    caption: "Түсіндірмесі", author: "Суреттің авторы", insert: "Мәтінге қою", drop: "Керек емес",
    big: "Сурет 8 МБ-тан аспауы керек.", failed: "Сурет жүктелмеді. Байланысты тексеріп, қайталаңыз.",
  },
  ru: {
    bold: "Жирный", heading: "Подзаголовок", list: "Список", quote: "Цитата", link: "Ссылка", photo: "Добавить фото",
    loading: "Загружаю…", sample: "текст", askLink: "Вставьте ссылку: https://…",
    caption: "Подпись", author: "Автор снимка", insert: "Вставить в текст", drop: "Не нужно",
    big: "Фото должно быть не больше 8 МБ.", failed: "Фото не загрузилось. Проверьте связь и попробуйте ещё раз.",
  },
};

type Loaded = { path: string; caption: string; author: string };
const clean = (value: string) => value.replace(/[[\]|]/g, " ").trim();

/** Поле с текстом статьи. Кнопки ставят разметку сами, запоминать знаки не нужно. */
export function BodyField({ name, label, lang, state, initial, rows, required, hint }: { name: string; label: string; lang: "kk" | "ru"; state: FormState; initial?: string | null; rows: number; required?: boolean; hint?: string }) {
  const w = WORDS[lang];
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded[]>([]);
  const area = () => document.getElementById(name) as HTMLTextAreaElement | null;

  const insert = (text: string, from: number, to: number, select?: [number, number]) => {
    const field = area();
    if (!field) return;
    field.setRangeText(text, from, to, "end");
    if (select) field.setSelectionRange(from + select[0], from + select[1]);
    field.focus();
  };

  const wrap = (before: string, after: string) => {
    const field = area();
    if (!field) return;
    const chosen = field.value.slice(field.selectionStart, field.selectionEnd) || w.sample;
    insert(before + chosen + after, field.selectionStart, field.selectionEnd, [before.length, before.length + chosen.length]);
  };

  /** Знак в начале каждой выбранной строки. Перед ней нужна пустая строка: это отдельный абзац. */
  const prefix = (mark: string) => {
    const field = area();
    if (!field) return;
    const start = field.value.lastIndexOf("\n", field.selectionStart - 1) + 1;
    const after = field.value.indexOf("\n", field.selectionEnd);
    const end = after === -1 ? field.value.length : after;
    const lines = (field.value.slice(start, end) || w.sample).split("\n").map((line) => mark + line.replace(/^(## |- |> )/, ""));
    const gap = start > 0 && !field.value.slice(0, start).endsWith("\n\n") ? "\n" : "";
    insert(gap + lines.join("\n"), start, end);
  };

  const addLink = () => {
    const address = window.prompt(w.askLink, "https://")?.trim();
    if (address && /^https?:\/\/[^\s)]+\.[^\s)]+$/i.test(address)) wrap("[", `](${address})`);
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    setError(null);
    setBusy(true);
    for (const file of files) {
      if (file.size > 8 * 1024 * 1024) {
        setError(w.big);
        continue;
      }
      const form = new FormData();
      form.append("photo", file);
      const result = await uploadPhotoAction(form).catch(() => ({ error: w.failed }));
      if ("path" in result) setLoaded((list) => [...list, { path: result.path, caption: "", author: "" }]);
      else setError(result.error);
    }
    setBusy(false);
  };

  const edit = (path: string, change: Partial<Loaded>) => setLoaded((list) => list.map((photo) => (photo.path === path ? { ...photo, ...change } : photo)));

  /** Несколько снимков подряд становятся галереей. Встают туда, где стоит курсор. */
  const place = () => {
    const field = area();
    if (!field) return;
    const lines = loaded.map(({ path, caption, author }) => {
      const words = [clean(caption), clean(author)];
      return `![${words[1] ? words.join(" | ") : words[0]}](${path})`;
    });
    const at = field.selectionEnd;
    const before = field.value.slice(0, at);
    const gap = !before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
    insert(`${gap}${lines.join("\n")}\n\n`, at, at);
    setLoaded([]);
  };

  // Enter в подписи не должен отправлять всю статью.
  const noSubmit = (event: KeyboardEvent) => event.key === "Enter" && event.preventDefault();
  const button = "min-h-10 rounded-md bg-aspan px-3 text-[0.9375rem] font-semibold text-kok hover:bg-aspan-deep disabled:opacity-60";

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => wrap("**", "**")}>{w.bold}</button>
        <button type="button" className={button} onClick={() => prefix("## ")}>{w.heading}</button>
        <button type="button" className={button} onClick={() => prefix("- ")}>{w.list}</button>
        <button type="button" className={button} onClick={() => prefix("> ")}>{w.quote}</button>
        <button type="button" className={button} onClick={addLink}>{w.link}</button>
        <button type="button" className={button} disabled={busy} onClick={() => picker.current?.click()}>{busy ? w.loading : w.photo}</button>
        <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={upload} />
      </div>
      {error && <p role="alert" className="mb-2 font-semibold text-al">{error}</p>}
      {loaded.length > 0 && (
        <div className="mb-3 space-y-3 bg-aspan p-4">
          {loaded.map((photo, i) => (
            <div key={photo.path} className="grid grid-cols-[6rem_1fr] items-center gap-3">
              <img src={asset(photo.path)} alt="" className="aspect-[4/3] w-full rounded-sm object-cover" />
              <div className="grid gap-2 sm:grid-cols-2">
                <input aria-label={`${w.caption} ${i + 1}`} placeholder={w.caption} value={photo.caption} maxLength={200} onKeyDown={noSubmit} onChange={(event) => edit(photo.path, { caption: event.target.value })} className="field" />
                <input aria-label={`${w.author} ${i + 1}`} placeholder={w.author} value={photo.author} maxLength={100} onKeyDown={noSubmit} onChange={(event) => edit(photo.path, { author: event.target.value })} className="field" />
              </div>
            </div>
          ))}
          <p className="flex flex-wrap gap-3">
            <button type="button" onClick={place} disabled={busy} className="button">{w.insert}</button>
            <button type="button" onClick={() => setLoaded([])} className="min-h-11 font-semibold text-kok underline underline-offset-4">{w.drop}</button>
          </p>
        </div>
      )}
      <Field name={name} label={label} state={state} initial={initial} rows={rows} required={required} hint={hint} />
    </div>
  );
}
