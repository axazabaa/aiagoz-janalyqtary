"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { forgetMeAction, letterAction, loginAction, payAction, removePostAction, replyAction, type SiteFormState } from "@/app/(site)/[locale]/actions";
import Link from "@/components/Link";
import { getPostText } from "@/i18n/posts";
import { DEMO } from "@/lib/demo";
import { formatPhone } from "@/lib/phone";
import type { Locale } from "@/lib/time";
import { SubmitButton } from "./bits";

const Alert = ({ text }: { text?: string }) => (text ? <p role="alert" className="font-semibold text-al">{text}</p> : null);
const LINK = "min-h-11 font-semibold text-kok underline underline-offset-4";

export function LoginForm({ locale, next }: { locale: Locale; next: string }) {
  const t = getPostText(locale);
  const [state, action] = useActionState<SiteFormState, FormData>(loginAction, null);
  const [restart, setRestart] = useState(false);
  const code = state?.step === "code" && !restart;

  return (
    <form action={(form) => { setRestart(false); action(form); }} className="max-w-md space-y-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      <Alert text={state?.errors?.form} />
      {code ? (
        <>
          <input type="hidden" name="step" value="code" />
          <input type="hidden" name="phone" value={state.phone} />
          <input type="hidden" name="consent" value="on" />
          {state.testCode ? (
            <p className="rounded-md bg-aspan px-4 py-3 font-semibold">{t.testCode(state.testCode)}</p>
          ) : (
            <p>{t.codeSent(formatPhone(state.phone ?? ""))}</p>
          )}
          <div>
            <label htmlFor="code" className="mb-1.5 block font-bold">{t.code}</label>
            <input key={state.phone} id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus className="field max-w-48 text-2xl tracking-[0.2em] tabular-nums" />
            <Alert text={state.errors?.code} />
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <SubmitButton>{t.enter}</SubmitButton>
            <SubmitButton name="again" value="1" className={LINK}>{t.resend}</SubmitButton>
            <button type="button" onClick={() => setRestart(true)} className={LINK}>{t.otherPhone}</button>
          </div>
        </>
      ) : (
        <>
          <div>
            <label htmlFor="phone" className="mb-1.5 block font-bold">{t.phone}</label>
            <input id="phone" name="phone" type="tel" autoComplete="tel" required defaultValue={state?.values?.phone ?? (DEMO ? "8 700 000 00 00" : "")} placeholder="8 701 123 45 67" aria-describedby="phone-hint" className="field text-xl" />
            <p id="phone-hint" className="mt-1 text-[0.9375rem] text-soft">{t.phoneHint}</p>
            <Alert text={state?.errors?.phone} />
          </div>
          <div>
            <label className="flex items-start gap-3">
              <input type="checkbox" name="consent" defaultChecked={state?.values?.consent === "on"} className="mt-1 size-5 shrink-0 accent-kok" />
              <span>
                {t.consent} <Link href={`/${locale}/ereje`} target="_blank" className="font-semibold text-kok underline underline-offset-4">{t.rules}</Link>
              </span>
            </label>
            <Alert text={state?.errors?.consent} />
          </div>
          <SubmitButton>{t.getCode}</SubmitButton>
        </>
      )}
    </form>
  );
}

/** canCall – модератор ждёт ответа: рядом стоит кнопка, которая сразу зовёт человека. */
export function ReplyForm({ locale, number, canCall }: { locale: Locale; number: number; canCall: boolean }) {
  const t = getPostText(locale);
  const [state, action] = useActionState<SiteFormState, FormData>(replyAction, null);
  return (
    <div className="border-t border-line pt-4">
      <form action={action}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="number" value={number} />
        <label htmlFor="message" className="sr-only">{t.reply}</label>
        <div className="flex items-end gap-2.5">
          <textarea id="message" name="message" rows={2} maxLength={1000} required placeholder={t.reply} defaultValue={state?.values?.message ?? ""} className="field" />
          <SubmitButton>{t.replySend}</SubmitButton>
        </div>
        <Alert text={state?.errors?.message} />
      </form>
      {canCall && (
        <form action={action} className="mt-1">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="number" value={number} />
          <input type="hidden" name="call" value="1" />
          <SubmitButton className={LINK}>{t.callEditor}</SubmitButton>
        </form>
      )}
    </div>
  );
}

export function RemoveButton({ locale, number }: { locale: Locale; number: number }) {
  const t = getPostText(locale);
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" onClick={() => setAsking(true)} className="min-h-11 font-semibold text-al underline underline-offset-4">{t.remove}</button>;
  return (
    <form action={removePostAction} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="number" value={number} />
      <span>{t.removeAsk}</span>
      <SubmitButton>{t.removeSure}</SubmitButton>
      <button type="button" onClick={() => setAsking(false)} className={LINK}>{t.cancel}</button>
    </form>
  );
}

/** Удаление всех своих данных: обещано в правилах, спрашиваем один раз. */
export function ForgetMe({ locale }: { locale: Locale }) {
  const t = getPostText(locale);
  const [state, action] = useActionState<SiteFormState, FormData>(forgetMeAction, null);
  const [asking, setAsking] = useState(false);
  return (
    <div className="mt-12 border-t border-line pt-4">
      {asking ? (
        <form action={action} className="max-w-2xl space-y-4 bg-aspan p-6">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="sure" value="1" />
          <p className="text-lg">{t.forgetAsk}</p>
          <Alert text={state?.errors?.form} />
          <p className="flex flex-wrap items-center gap-5">
            <SubmitButton>{t.forgetSure}</SubmitButton>
            <button type="button" onClick={() => setAsking(false)} className={LINK}>{t.cancel}</button>
          </p>
        </form>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className="min-h-11 text-soft underline underline-offset-4 hover:text-al">{t.forget}</button>
      )}
    </div>
  );
}

type Term = { term: string; name: string; amount: number };

export function PayForm({ locale, postId, terms, methods }: { locale: Locale; postId: string; terms: Term[]; methods: { halyk: boolean; kaspi: boolean; test: boolean } }) {
  const t = getPostText(locale);
  const [state, action] = useActionState<SiteFormState, FormData>(payAction, null);
  if (!methods.halyk && !methods.kaspi) {
    return <p>{t.payNone} <Link href={`/${locale}/hat`} className="font-semibold text-kok underline underline-offset-4">{t.letterTitle}</Link></p>;
  }
  const card = "flex cursor-pointer gap-3 rounded-md p-4 ring-1 ring-line ring-inset has-checked:bg-aspan has-checked:ring-2 has-checked:ring-kok has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-al";
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="postId" value={postId} />
      <Alert text={state?.errors?.form} />
      <div className="grid gap-3 sm:grid-cols-3">
        {terms.map((term, i) => (
          <label key={term.term} className={`${card} flex-col gap-0!`}>
            <input type="radio" name="term" value={term.term} defaultChecked={i === Math.min(1, terms.length - 1)} className="sr-only" />
            <span className="font-semibold">{term.name}</span>
            <span className="head text-[1.625rem]">{t.tenge(term.amount)}</span>
          </label>
        ))}
      </div>
      <div className="space-y-3">
        {methods.halyk && (
          <label className={card}>
            <input type="radio" name="method" value="halyk" defaultChecked className="mt-1 size-5 shrink-0 accent-kok" />
            <span><span className="block font-bold">{t.payHalyk}</span><span className="text-soft">{t.payHalykNote}</span></span>
          </label>
        )}
        {methods.kaspi && (
          <label className={card}>
            <input type="radio" name="method" value="kaspi" defaultChecked={!methods.halyk} className="mt-1 size-5 shrink-0 accent-kok" />
            <span><span className="block font-bold">{t.payKaspi}</span><span className="text-soft">{t.payKaspiNote}</span></span>
          </label>
        )}
      </div>
      {methods.test && <p className="text-[0.9375rem] text-soft">{t.testMode}</p>}
      <SubmitButton className="button text-lg">{t.pay}</SubmitButton>
    </form>
  );
}

/** Ждёт деньги: раз в четыре секунды спрашивает сервер и обновляет страницу, когда статус сменился. */
export function PayWatcher({ id, status, expiresAt, locale }: { id: string; status: string; expiresAt: number; locale: Locale }) {
  const t = getPostText(locale);
  const [left, setLeft] = useState<number | null>(null);
  const done = useRef(false);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.round((expiresAt - Date.now()) / 1000)));
    const ask = async () => {
      if (done.current || document.hidden) return;
      const answer = await fetch(`/api/orders/${id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (answer && answer.status !== status) {
        done.current = true;
        window.location.reload();
      }
    };
    tick();
    const clock = setInterval(tick, 1000);
    const poll = setInterval(ask, 4000);
    // Человек вернулся из приложения банка: спрашиваем сразу, не дожидаясь очередных четырёх секунд.
    document.addEventListener("visibilitychange", ask);
    return () => {
      clearInterval(clock);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [id, status, expiresAt]);
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className="inline-flex items-center gap-2.5"><span aria-hidden className="size-3 animate-pulse rounded-full bg-jasyl" />{t.waiting}</span>
      {left !== null && <span className="font-semibold tabular-nums">{t.timeLeft}: {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>}
    </p>
  );
}

export function LetterForm({ locale, kind: first }: { locale: Locale; kind: "news" | "question" | "ad" }) {
  const t = getPostText(locale);
  const [state, action] = useActionState<SiteFormState, FormData>(letterAction, null);
  const [kind, setKind] = useState(first);
  const [again, setAgain] = useState(0);
  if (state?.done && again === 0) {
    return (
      <div role="status" className="max-w-[40rem] bg-aspan p-6">
        <p className="head text-[1.625rem]">{t.letterDone}</p>
        <button type="button" onClick={() => setAgain(1)} className="button button-quiet mt-4">{t.letterAgain}</button>
      </div>
    );
  }
  const label = "mb-1.5 block font-bold";
  return (
    <form action={(form) => { setAgain(0); action(form); }} className="max-w-[40rem] space-y-6">
      <input type="hidden" name="locale" value={locale} />
      <Alert text={state?.errors?.form} />
      <div className="flex flex-wrap gap-2">
        {(["news", "question", "ad"] as const).map((value) => (
          <label key={value} className="flex min-h-11 cursor-pointer items-center rounded-full px-4 font-semibold ring-1 ring-line ring-inset has-checked:bg-kok has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-al">
            <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="sr-only" />
            {t.letterKinds[value]}
          </label>
        ))}
      </div>
      <div>
        <label htmlFor="letter-text" className={label}>{t.letterText[kind]}</label>
        <textarea id="letter-text" name="text" required minLength={10} maxLength={4000} rows={7} defaultValue={state?.values?.text ?? ""} className="field" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="letter-name" className={label}>{t.contactName}</label>
          <input id="letter-name" name="name" required minLength={2} maxLength={80} autoComplete="name" defaultValue={state?.values?.name ?? ""} className="field" />
        </div>
        <div>
          <label htmlFor="letter-contact" className={label}>{t.letterContact}</label>
          <input id="letter-contact" name="contact" required minLength={5} maxLength={120} defaultValue={state?.values?.contact ?? ""} className="field" />
        </div>
      </div>
      <div>
        <label htmlFor="letter-photo" className={label}>{t.letterPhoto}</label>
        <input id="letter-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="block w-full file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-md file:border-0 file:bg-aspan-deep file:px-4 file:font-semibold" />
      </div>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[999rem]" />
      <div>
        <SubmitButton>{t.letterSend}</SubmitButton>
        <p className="mt-2 text-[0.9375rem] text-soft">{t.letterConsent} <Link href={`/${locale}/ereje`} className="text-kok underline underline-offset-4">{t.rules}</Link></p>
      </div>
    </form>
  );
}
