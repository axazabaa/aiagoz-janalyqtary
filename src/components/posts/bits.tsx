"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { reportAction, revealPhoneAction } from "@/app/(site)/[locale]/actions";
import { getPostText } from "@/i18n/posts";
import { formatPhone } from "@/lib/phone";
import type { Locale } from "@/lib/time";

export function SubmitButton({ children, busy, className = "button" }: { children: ReactNode; busy?: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${className} disabled:cursor-wait disabled:opacity-65`}>
      {pending ? (busy ?? "…") : children}
    </button>
  );
}

/** Считает просмотр один раз, когда страницу действительно открыли, а не подгрузили заранее. */
export function CountView(props: { post?: number; article?: string }) {
  const sent = useRef(false);
  const body = JSON.stringify(props);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void fetch("/api/view", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  }, [body]);
  return null;
}

/** Номер приходит с сервера только по нажатию: так его не соберут программы. */
export function PhoneButton({ number, title, locale }: { number: number; title: string; locale: Locale }) {
  const t = getPostText(locale);
  const [phone, setPhone] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "none">("idle");
  if (phone) {
    const text = locale === "kk" ? `Сәлеметсіз бе! «${title}» жазбасы бойынша жазып отырмын.` : `Здравствуйте! Пишу по объявлению «${title}».`;
    return (
      <div className="space-y-2.5">
        <a href={`tel:${phone}`} className="button w-full text-xl">{formatPhone(phone)}</a>
        <a href={`https://wa.me/${phone.slice(1)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="button w-full bg-jasyl! hover:bg-[#005c3b]!">
          {t.whatsapp}
        </a>
      </div>
    );
  }
  return (
    <button
      type="button"
      disabled={state !== "idle"}
      className="button w-full text-lg disabled:opacity-65"
      onClick={async () => {
        setState("busy");
        const result = await revealPhoneAction(number).catch(() => null);
        setPhone(result);
        setState(result ? "idle" : "none");
      }}
    >
      {state === "none" ? t.noPhone : t.showPhone}
    </button>
  );
}

export function ReportButton({ number, locale }: { number: number; locale: Locale }) {
  const t = getPostText(locale);
  const [state, setState] = useState<"closed" | "open" | "done">("closed");
  if (state === "done") return <p role="status" className="font-semibold text-jasyl">{t.reportDone}</p>;
  if (state === "closed") {
    return (
      <button type="button" onClick={() => setState("open")} className="min-h-11 text-soft underline underline-offset-4 hover:text-al">
        {t.report}
      </button>
    );
  }
  return (
    <form
      className="space-y-2"
      action={async (form) => {
        if (await reportAction(number, String(form.get("reason") ?? ""))) setState("done");
      }}
    >
      <label htmlFor="report-reason" className="block text-[0.9375rem]">{t.reportHint}</label>
      <textarea id="report-reason" name="reason" required rows={3} maxLength={500} className="field" />
      <SubmitButton className="button button-quiet">{t.reportSend}</SubmitButton>
    </form>
  );
}

const ICONS = {
  whatsapp: <path d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.6-1.2A9 9 0 1 0 12 3Zm4.6 12.4c-.2.6-1.1 1.1-1.6 1.1-1.1.1-3.300-.5-5.300-2.500-2.100-2-2.700-4.100-2.700-5.100 0-1 .6-1.700 1-2 .3-.2.900-.2 1.100.2l.9 1.900c.1.200 0 .500-.1.700l-.7.900c.4 1.300 1.900 2.700 3.200 3.100l.9-.8c.2-.2.500-.2.700-.1l1.900.9c.6.300.700.900.7 1.700Z" />,
  telegram: <path d="M20.700 4.200 3.400 10.900c-1 .4-1 1.100-.2 1.400l4.400 1.400 1.700 5.200c.2.600.4.800.8.800.4 0 .6-.2.900-.5l2.100-2.100 4.400 3.300c.8.400 1.400.2 1.600-.8l2.900-13.900c.3-1.200-.5-1.800-1.300-1.500ZM9 13.400l8.500-5.400c.4-.2.8-.1.500.200l-7 6.300-.3 3Z" />,
};

export function ShareBar({ title, locale }: { title: string; locale: Locale }) {
  const t = getPostText(locale);
  const [copied, setCopied] = useState(false);
  const open = (make: (url: string) => string) => () => window.open(make(window.location.href), "_blank", "noopener,noreferrer");
  const round = "grid size-11 place-items-center rounded-full bg-aspan text-kok hover:bg-aspan-deep";
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <span className="mr-1 font-semibold">{t.share}</span>
      <button type="button" aria-label="WhatsApp" className={round} onClick={open((url) => `https://wa.me/?text=${encodeURIComponent(`${title}\n${url}`)}`)}>
        <svg viewBox="0 0 24 24" className="size-6 fill-current" aria-hidden>{ICONS.whatsapp}</svg>
      </button>
      <button type="button" aria-label="Telegram" className={round} onClick={open((url) => `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`)}>
        <svg viewBox="0 0 24 24" className="size-6 fill-current" aria-hidden>{ICONS.telegram}</svg>
      </button>
      <button
        type="button"
        className="min-h-11 rounded-full bg-aspan px-4 font-semibold text-kok hover:bg-aspan-deep"
        onClick={async () => {
          await navigator.clipboard.writeText(window.location.href).catch(() => {});
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        <span aria-live="polite">{copied ? t.copied : t.copy}</span>
      </button>
    </div>
  );
}
