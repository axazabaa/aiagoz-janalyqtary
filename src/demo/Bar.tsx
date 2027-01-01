"use client";

import { useEffect, useState } from "react";
import Link from "@/components/Link";
import type { Locale } from "@/lib/time";
import { installBrowserServer } from "./browser-server";
import { reset } from "./store";
import { BAR, DESK_BAR } from "./text";

if (typeof window !== "undefined") installBrowserServer();

/** Полоса сверху: человек сразу видит, что это показ, и может открыть панель редакции. */
export function DemoBar({ place }: { place: Locale | "desk" }) {
  const [note, setNote] = useState(false);
  const desk = place === "desk";
  const text = BAR[desk ? "kk" : place];

  useEffect(() => {
    document.documentElement.removeAttribute("data-wait");
    // Возврат кнопкой «Назад» достаёт страницу из памяти браузера такой, какой её оставили. Нужна свежая.
    const back = (event: PageTransitionEvent) => { if (event.persisted) window.location.reload(); };
    const show = () => setNote(true);
    // Статьи, номера, справочник и настройки здесь только для просмотра: сохранять их некуда.
    const submit = (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement;
      if (!desk || form.getAttribute("role") === "search" || form.closest("[data-live]")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      show();
    };
    window.addEventListener("pageshow", back);
    window.addEventListener("korsetu", show);
    window.addEventListener("submit", submit, true);
    return () => {
      window.removeEventListener("pageshow", back);
      window.removeEventListener("korsetu", show);
      window.removeEventListener("submit", submit, true);
    };
  }, [desk]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(false), 6000);
    return () => clearTimeout(timer);
  }, [note]);

  const link = "inline-flex min-h-11 items-center font-bold text-kok underline underline-offset-4 hover:text-al sm:min-h-0";
  return (
    <>
      <div className="bg-[#fff1cc] text-[0.9375rem]">
        <div className="wrap flex flex-wrap items-center justify-between gap-x-8 py-1.5">
          <p className="max-w-[88ch]">{desk ? DESK_BAR.note : text.note}</p>
          <p className="flex flex-wrap gap-x-5">
            <Link href={desk ? "/kk" : "/redaksia"} className={link}>{desk ? DESK_BAR.site : text.desk}</Link>
            {desk && <button type="button" onClick={() => { reset(); window.location.assign(window.location.pathname); }} className={link}>{text.again}</button>}
          </p>
        </div>
      </div>
      {note && <p role="status" className="fixed inset-x-4 bottom-5 z-50 mx-auto max-w-xl rounded-md bg-kok-deep px-5 py-4 text-center font-semibold text-white shadow-[0_10px_30px_rgb(26_47_120/0.4)]">{DESK_BAR.saved}</p>}
    </>
  );
}
