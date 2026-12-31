"use client";

import Image from "next/image";
import { type KeyboardEvent, useRef, useState } from "react";

export type GalleryPhoto = { path: string; caption?: string | null; credit?: string | null };

const Arrow = ({ back }: { back?: boolean }) => (
  <svg viewBox="0 0 24 24" className={`size-7 ${back ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m9 5 7 7-7 7" />
  </svg>
);

/** Снимки сеткой. По нажатию открываются во весь экран, листаются стрелками. */
export function Gallery({ photos, labels, layout = "grid" }: { photos: GalleryPhoto[]; labels: { open: string; close: string; next: string; back: string }; layout?: "grid" | "lead" }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  if (!photos.length) return null;
  const current = photos[index] ?? photos[0];
  const move = (step: number) => setIndex((value) => (value + step + photos.length) % photos.length);
  const show = (at: number) => {
    setIndex(at);
    dialog.current?.showModal();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight") move(1);
    if (event.key === "ArrowLeft") move(-1);
  };
  const single = photos.length === 1;

  return (
    <>
      <div role="list" className={layout === "lead" ? "grid grid-cols-4 gap-2" : single ? "" : "grid grid-cols-2 gap-3"}>
        {photos.map((photo, i) => {
          const big = layout === "lead" && i === 0;
          return (
            <div role="listitem" key={photo.path} className={big ? "col-span-4" : layout === "grid" && photos.length % 2 === 1 && i === 0 ? "col-span-2" : ""}>
              <button type="button" onClick={() => show(i)} aria-label={`${labels.open}: ${photo.caption ?? i + 1}`} className="block w-full cursor-zoom-in overflow-hidden rounded-sm bg-aspan">
                <Image
                  src={photo.path}
                  alt={photo.caption ?? ""}
                  width={1100}
                  height={733}
                  priority={big}
                  sizes={big || single ? "(min-width: 900px) 760px, 100vw" : "(min-width: 900px) 360px, 50vw"}
                  className={`w-full transition-transform duration-300 hover:scale-[1.02] ${big ? "aspect-[3/2] max-h-[34rem] object-contain" : single ? "max-h-[38rem] object-contain" : layout === "lead" ? "aspect-square object-cover" : "aspect-[4/3] object-cover"}`}
                />
              </button>
              {layout === "grid" && (photo.caption || photo.credit) && (
                <p className="mt-1.5 font-sans text-[0.9375rem] leading-snug text-soft">
                  {photo.caption}
                  {photo.credit && <span className="block text-sm">{photo.credit}</span>}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <dialog
        ref={dialog}
        onKeyDown={onKeyDown}
        onClick={(event) => event.target === dialog.current && dialog.current?.close()}
        className="on-blue m-0 h-dvh font-sans max-h-none w-full max-w-none bg-kok-deep/97 p-0 text-white"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-14 shrink-0 items-center justify-between px-4">
            <span className="tabular-nums">{index + 1} / {photos.length}</span>
            <button type="button" onClick={() => dialog.current?.close()} className="h-11 px-3 font-bold">{labels.close}</button>
          </div>
          <div className="relative min-h-0 flex-1">
            {current && <Image key={current.path} src={current.path} alt={current.caption ?? ""} fill sizes="100vw" className="pointer-events-none object-contain" />}
            {!single && (
              <>
                <button type="button" onClick={() => move(-1)} aria-label={labels.back} className="absolute top-1/2 left-2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-kok/80 hover:bg-kok"><Arrow back /></button>
                <button type="button" onClick={() => move(1)} aria-label={labels.next} className="absolute top-1/2 right-2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-kok/80 hover:bg-kok"><Arrow /></button>
              </>
            )}
          </div>
          <p className="min-h-16 shrink-0 px-5 py-4 text-center font-sans text-base">
            {current?.caption}
            {current?.credit && <span className="block text-sm text-white/80">{current.credit}</span>}
          </p>
        </div>
      </dialog>
    </>
  );
}
