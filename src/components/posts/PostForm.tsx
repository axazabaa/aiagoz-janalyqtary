"use client";

import { useActionState, useRef, useState } from "react";
import { savePostAction, type SiteFormState } from "@/app/(site)/[locale]/actions";
import { getPostText } from "@/i18n/posts";
import { DEMO } from "@/lib/demo";
import { POST_RUBRICS, type PostRubricSlug } from "@/lib/post-rubrics";
import type { Locale } from "@/lib/time";
import { SubmitButton } from "./bits";

export type PostInitial = {
  number: number | null;
  /** Объявление сейчас на сайте: на время проверки оно оттуда уйдёт. */
  live: boolean;
  rubric: string;
  title: string;
  text: string;
  priceKind: string;
  price: string;
  place: string;
  sourceUrl: string;
  contactName: string;
  contactPhone: string;
  photos: string[];
  video: string | null;
};

const MAX = 5;

/** Снимок уменьшается прямо в телефоне: загрузка быстрее и меньше трафика. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

export function PostForm({ locale, initial }: { locale: Locale; initial: PostInitial }) {
  const t = getPostText(locale);
  const [state, action] = useActionState<SiteFormState, FormData>(savePostAction, null);
  const start = { ...initial, ...state?.values };
  const [rubric, setRubric] = useState(initial.rubric);
  const [priceKind, setPriceKind] = useState(initial.priceKind);
  const [photos, setPhotos] = useState(initial.photos);
  const [video, setVideo] = useState(initial.video);
  const [busy, setBusy] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [length, setLength] = useState(initial.text.length);
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const kind = POST_RUBRICS.find((item) => item.slug === rubric);

  const addPhotos = async (files: FileList | null) => {
    setUploadError(null);
    const chosen = Array.from(files ?? []).slice(0, MAX - photos.length);
    if (photoInput.current) photoInput.current.value = "";
    // Счётчик ставим сразу на все снимки: пока хоть один в пути, отправить форму нельзя.
    setBusy((n) => n + chosen.length);
    for (const file of chosen) {
      try {
        const body = new FormData();
        const small = await shrink(file);
        body.append("file", new File([small], "photo", { type: small.type || file.type }));
        const response = await fetch("/api/upload", { method: "POST", body });
        if (!response.ok) throw new Error(String(response.status));
        const { path } = (await response.json()) as { path: string };
        setPhotos((list) => [...list, path].slice(0, MAX));
      } catch {
        setUploadError(t.uploadFailed);
      } finally {
        setBusy((n) => n - 1);
      }
    }
  };

  const addVideo = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    setBusy((n) => n + 1);
    try {
      if (file.size > 60 * 1024 * 1024) throw new Error("size");
      const response = await fetch("/api/upload?kind=video", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file });
      if (!response.ok) throw new Error(String(response.status));
      setVideo(((await response.json()) as { path: string }).path);
    } catch {
      setUploadError(t.videoFailed);
    } finally {
      setBusy((n) => n - 1);
      if (videoInput.current) videoInput.current.value = "";
    }
  };

  const error = (name: keyof NonNullable<NonNullable<SiteFormState>["errors"]>) => {
    const text = state?.errors?.[name];
    return text ? <p id={`${name}-error`} className="mt-1 font-semibold text-al">{text}</p> : null;
  };
  const field = (name: "title" | "text" | "price" | "place" | "sourceUrl" | "contactName" | "contactPhone") => ({
    id: name,
    name,
    defaultValue: start[name] ?? "",
    className: `field ${state?.errors?.[name] ? "border-al!" : ""}`,
    "aria-invalid": state?.errors?.[name] ? true : undefined,
    "aria-describedby": state?.errors?.[name] ? `${name}-error` : undefined,
  });
  const label = "mb-1.5 block font-bold";
  const chip = "flex min-h-11 cursor-pointer items-center rounded-full px-4 font-semibold ring-1 ring-line ring-inset has-checked:bg-kok has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-al";

  return (
    <form action={action} className="max-w-[44rem] space-y-7">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="number" value={initial.number ?? ""} />
      <input type="hidden" name="photos" value={JSON.stringify(photos)} />
      <input type="hidden" name="video" value={video ?? ""} />
      {state?.errors?.form && <p role="alert" className="rounded-md bg-al px-4 py-3 font-semibold text-white">{state.errors.form}</p>}

      <fieldset>
        <legend className={label}>{t.rubric}</legend>
        <div className="flex flex-wrap gap-2">
          {POST_RUBRICS.map((item) => (
            <label key={item.slug} className={chip}>
              <input type="radio" name="rubric" value={item.slug} checked={rubric === item.slug} onChange={() => setRubric(item.slug as PostRubricSlug)} className="sr-only" />
              {item[locale]}
            </label>
          ))}
        </div>
        {error("rubric")}
      </fieldset>

      <div>
        <label htmlFor="title" className={label}>{t.title}</label>
        <input {...field("title")} required minLength={5} maxLength={90} placeholder={t.titleHint} />
        {error("title")}
      </div>

      <div>
        <label htmlFor="text" className={label}>{t.text}</label>
        <textarea {...field("text")} required minLength={10} rows={7} maxLength={3000} placeholder={t.textHint} onChange={(event) => setLength(event.target.value.length)} />
        <p className="mt-1 text-right text-[0.9375rem] text-soft tabular-nums">{length} / 3000</p>
        {error("text")}
      </div>

      {kind?.price && (
        <fieldset>
          <legend className={label}>{rubric === "jumys" ? t.salary : t.price}</legend>
          <div className="flex flex-wrap items-center gap-2">
            {(["fixed", "negotiable", ...(rubric === "jumys" ? [] : ["free"])] as const).map((value) => (
              <label key={value} className={chip}>
                <input type="radio" name="priceKind" value={value} checked={priceKind === value} onChange={() => setPriceKind(value)} className="sr-only" />
                {value === "fixed" ? t.fixed : value === "negotiable" ? t.negotiable : t.free}
              </label>
            ))}
            {priceKind === "fixed" && <input {...field("price")} inputMode="numeric" aria-label={rubric === "jumys" ? t.salary : t.price} placeholder="15 000" className={`${field("price").className} max-w-44`} />}
          </div>
          {error("price")}
        </fieldset>
      )}

      <div>
        <p className={label}>{t.photos}</p>
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {photos.map((path, i) => (
            <li key={path} className="relative">
              <img src={path} alt="" className="aspect-square w-full rounded-md bg-aspan object-cover" />
              <button type="button" onClick={() => setPhotos((list) => list.filter((item) => item !== path))} aria-label={`${t.removePhoto} ${i + 1}`} className="absolute -top-2 -right-2 grid size-9 place-items-center rounded-full bg-al font-bold text-white shadow">×</button>
              {i > 0 && (
                <button type="button" onClick={() => setPhotos((list) => [path, ...list.filter((item) => item !== path)])} className="mt-1 min-h-9 w-full text-sm font-semibold text-kok underline underline-offset-2">{t.makeFirst}</button>
              )}
            </li>
          ))}
          {photos.length < MAX && (
            <li>
              <button type="button" onClick={() => photoInput.current?.click()} disabled={busy > 0} className="grid aspect-square w-full place-items-center rounded-md border-2 border-dashed border-kok/50 p-2 text-center text-[0.9375rem] font-semibold text-kok hover:bg-aspan disabled:opacity-60">
                {busy > 0 ? t.uploading : <span><span className="block text-3xl leading-none">+</span>{t.addPhoto}</span>}
              </button>
              <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(event) => addPhotos(event.target.files)} />
            </li>
          )}
        </ul>
        <p className="mt-1.5 text-[0.9375rem] text-soft">{t.photosHint}</p>
        {error("photos")}
        {uploadError && <p role="alert" className="mt-1 font-semibold text-al">{uploadError}</p>}
      </div>

      {/* В показательной версии ролик хранить негде. */}
      {rubric === "jerles" && !DEMO && (
        <div>
          <p className={label}>{t.video}</p>
          {video ? (
            <div>
              <video src={video} controls preload="metadata" className="max-h-72 rounded-md bg-ink" />
              <button type="button" onClick={() => setVideo(null)} className="mt-1 min-h-11 font-semibold text-kok underline underline-offset-4">{t.removeVideo}</button>
            </div>
          ) : (
            <button type="button" onClick={() => videoInput.current?.click()} disabled={busy > 0} className="button button-quiet">{busy > 0 ? t.uploading : t.addVideo}</button>
          )}
          {/* quicktime – так iPhone называет свои ролики, внутри тот же MP4 */}
          <input ref={videoInput} type="file" accept="video/mp4,video/quicktime,video/webm" hidden onChange={(event) => addVideo(event.target.files?.[0])} />
          <p className="mt-1.5 text-[0.9375rem] text-soft">{t.videoHint}</p>
        </div>
      )}

      <div>
        <label htmlFor="place" className={label}>{rubric === "jerles" ? t.country : t.place}</label>
        <input {...field("place")} maxLength={80} />
        {error("place")}
      </div>

      {rubric === "habar" && (
        <div>
          <label htmlFor="sourceUrl" className={label}>{t.sourceUrl}</label>
          <input {...field("sourceUrl")} type="url" placeholder="https://" />
          <p className="mt-1 text-[0.9375rem] text-soft">{t.sourceHint}</p>
          {error("sourceUrl")}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="contactName" className={label}>{t.contactName}</label>
          <input {...field("contactName")} required minLength={2} maxLength={60} autoComplete="name" />
          {error("contactName")}
        </div>
        <div>
          <label htmlFor="contactPhone" className={label}>{t.contactPhone}</label>
          <input {...field("contactPhone")} type="tel" required autoComplete="tel" />
          <p className="mt-1 text-[0.9375rem] text-soft">{t.phoneHint}</p>
          {error("contactPhone")}
        </div>
      </div>

      {initial.number && <p className="bg-aspan px-4 py-3">{t.editNote}{initial.live && ` ${t.editLive}`}</p>}
      <div>
        <SubmitButton busy={t.sending} disabled={busy > 0} className="button w-full text-lg sm:w-auto sm:px-8">{initial.number ? t.save : t.send}</SubmitButton>
        {busy > 0 && <p role="status" className="mt-2 text-soft">{t.uploadWait}</p>}
      </div>
    </form>
  );
}
