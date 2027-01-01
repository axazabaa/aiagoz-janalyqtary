"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { reportAction, revealPhoneAction } from "@/app/(site)/[locale]/actions";
import { getPostText } from "@/i18n/posts";
import { formatPhone } from "@/lib/phone";
import type { Locale } from "@/lib/time";

export function SubmitButton({ children, busy, className = "button", disabled, name, value }: { children: ReactNode; busy?: string; className?: string; disabled?: boolean; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending || disabled} className={`${className} disabled:cursor-wait disabled:opacity-65`}>
      {pending ? (busy ?? "…") : children}
    </button>
  );
}

/** Считает просмотр один раз, когда страницу действительно открыли, а не подгрузили заранее. */
export function CountView(props: { post?: number; article?: string }) {
  const sent = useRef<string | null>(null);
  const body = JSON.stringify(props);
  useEffect(() => {
    if (sent.current === body) return;
    sent.current = body;
    void fetch("/api/view", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  }, [body]);
  return null;
}

/** Номер приходит с сервера только по нажатию: так его не соберут программы. */
export function PhoneButton({ number, title, locale }: { number: number; title: string; locale: Locale }) {
  const t = getPostText(locale);
  const [phone, setPhone] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "limit" | "none">("idle");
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
  if (state === "limit" || state === "none") return <p role="status" className="font-semibold">{state === "limit" ? t.phoneLimit : t.noPhone}</p>;
  return (
    <button
      type="button"
      disabled={state === "busy"}
      className="button w-full text-lg disabled:opacity-65"
      onClick={async () => {
        setState("busy");
        const result = await revealPhoneAction(number).catch(() => null);
        // Сеть подвела – кнопка снова живая, можно нажать ещё раз.
        if (!result) return setState("idle");
        if ("phone" in result) setPhone(result.phone);
        else setState(result.error);
      }}
    >
      {t.showPhone}
    </button>
  );
}

export function ReportButton({ number, locale }: { number: number; locale: Locale }) {
  const t = getPostText(locale);
  const [state, setState] = useState<"closed" | "open" | "failed" | "done">("closed");
  const [reason, setReason] = useState("");
  if (state === "done") return <p role="status" className="font-semibold text-jasyl">{t.reportDone}</p>;
  if (state === "closed") {
    return (
      <button type="button" onClick={() => setState("open")} className="min-h-11 text-soft underline underline-offset-4 hover:text-al">
        {t.report}
      </button>
    );
  }
  return (
    <form className="space-y-2" action={async () => setState((await reportAction(number, reason).catch(() => false)) ? "done" : "failed")}>
      <label htmlFor="report-reason" className="block text-[0.9375rem]">{t.reportHint}</label>
      <textarea id="report-reason" value={reason} onChange={(event) => setReason(event.target.value)} required rows={3} maxLength={500} className="field" />
      {state === "failed" && <p role="alert" className="font-semibold text-al">{t.reportLimit}</p>}
      <SubmitButton className="button button-quiet">{t.reportSend}</SubmitButton>
    </form>
  );
}

const ICONS = {
  whatsapp: <path d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.6-1.2A9 9 0 1 0 12 3Zm4.6 12.4c-.2.6-1.1 1.1-1.6 1.1-1.1.1-3.3-.5-5.3-2.5-2.1-2-2.7-4.1-2.7-5.1 0-1 .6-1.7 1-2 .3-.2.9-.2 1.1.2l.9 1.9c.1.2 0 .5-.1.7l-.7.9c.4 1.3 1.9 2.7 3.2 3.1l.9-.8c.2-.2.5-.2.7-.1l1.9.9c.6.3.7.9.7 1.7Z" />,
  telegram: <path d="M20.7 4.2 3.4 10.9c-1 .4-1 1.1-.2 1.4l4.4 1.4 1.7 5.2c.2.6.4.8.8.8.4 0 .6-.2.9-.5l2.1-2.1 4.4 3.3c.8.4 1.4.2 1.6-.8l2.9-13.9c.3-1.2-.5-1.8-1.3-1.5ZM9 13.4l8.5-5.4c.4-.2.8-.1.5.2l-7 6.3-.3 3Z" />,
};
/** В буфер обмена браузер пускает только по HTTPS, поэтому есть старый запасной способ. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.append(field);
    field.select();
    const ok = document.execCommand("copy");
    field.remove();
    return ok;
  }
}

/** На телефоне свой экран не отсканируешь. Картинку можно открыть в сканере банка из галереи. */
export function SaveQr({ locale, number }: { locale: Locale; number: number }) {
  const t = getPostText(locale);
  const save = async () => {
    const svg = document.querySelector("#qr svg");
    if (!svg) return;
    const copy = svg.cloneNode(true) as SVGElement;
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.setAttribute("width", "1000");
    copy.setAttribute("height", "1000");
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1000;
    const pen = canvas.getContext("2d");
    if (!pen) return;
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, 1000, 1000);
    pen.drawImage(image, 0, 0, 1000, 1000);
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `aiagoz-qr-${number}.png`;
    link.click();
  };
  return (
    <p className="text-[0.9375rem] text-soft">
      {t.saveQrNote}{" "}
      <button type="button" onClick={() => void save()} className="font-semibold text-kok underline underline-offset-4">{t.saveQr}</button>
    </p>
  );
}

export function ShareBar({ title, locale }: { title: string; locale: Locale }) {
  const t = getPostText(locale);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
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
          setCopied((await copyText(window.location.href)) ? "yes" : "no");
          setTimeout(() => setCopied(null), 2000);
        }}
      >
        <span aria-live="polite">{copied === "yes" ? t.copied : copied === "no" ? t.copyFailed : t.copy}</span>
      </button>
    </div>
  );
}
