"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { normalizePhone } from "@/lib/phone";
import { safeNext } from "@/lib/safe-next";
import { isLocale, type Locale } from "@/lib/time";
import { getPostText, type PostText } from "@/i18n/posts";
import { letterInput, saveLetter } from "@/server/letters";
import { limited } from "@/server/limits";
import { MediaError, saveImage } from "@/server/media";
import { claimPaid, createOrder, hasMoneyInPlay, PayError, payInTestMode } from "@/server/payments/orders";
import { createPost, PostError, removeMine, renewFree, reportPost, revealPhone, sendReply, updatePost } from "@/server/posts/posts";
import { type PostErrorKey, postInput } from "@/server/posts/validation";
import { confirmCode, forgetReader, requestCode } from "@/server/reader/account";
import { closeSession, requireReader, startSession } from "@/server/reader/session";
import { clientIp } from "@/server/request";

type ErrorKey = keyof PostText["errors"];
export type SiteFormState = {
  errors?: Partial<Record<PostErrorKey | "form" | "consent" | "phone" | "code" | "message", string>>;
  values?: Record<string, string>;
  step?: "code";
  phone?: string;
  testCode?: string;
  done?: boolean;
} | null;

const localeOf = (form: FormData): Locale => {
  const value = String(form.get("locale"));
  return isLocale(value) ? value : "kk";
};
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value > 0 && value < 2_000_000_000;
const numberOf = (form: FormData): number => {
  const value = Number(form.get("number"));
  return isNumber(value) ? value : 0;
};
const strings = (form: FormData): Record<string, string> =>
  Object.fromEntries([...form.entries()].filter((entry): entry is [string, string] => typeof entry[1] === "string"));

/* ---------- Кабинетке кіру ---------- */

export async function loginAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  const e = getPostText(locale).errors;
  const values = strings(form);
  const phone = normalizePhone(values.phone ?? "");
  if (!phone) return { errors: { phone: e.phone }, values };
  if (values.consent !== "on") return { errors: { consent: e.consent }, values };

  if (values.step !== "code" || values.again === "1") {
    const result = await requestCode(phone, await clientIp());
    if (result.state === "sent") return { step: "code", phone };
    if (result.state === "test") return { step: "code", phone, testCode: result.code };
    // Код уже в пути: остаёмся на шаге, где его вводят.
    if (result.state === "wait" || values.step === "code") return { step: "code", phone, errors: { form: e[result.state] } };
    return { errors: { form: e[result.state] }, values };
  }

  const code = (values.code ?? "").replace(/\D/g, "");
  // Недописанный код попыткой не считаем.
  if (code.length !== 6) return { step: "code", phone, errors: { code: e.code } };
  if (await limited(`login:${await clientIp()}`, 30, 15)) return { step: "code", phone, errors: { code: e.throttled } };
  const session = await confirmCode(phone, code);
  if (!session) return { step: "code", phone, errors: { code: e.code } };
  await startSession(session.token);
  redirect(safeNext(values.next, `/${locale}/kabinet`));
}

export async function signOutReaderAction(form: FormData): Promise<void> {
  await closeSession();
  redirect(`/${localeOf(form)}/jazbalar`);
}

/** «Удалить мои данные»: обещано в правилах, поэтому работает без обращения в редакцию. */
export async function forgetMeAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  const reader = await requireReader(locale, `/${locale}/kabinet`);
  if (form.get("sure") !== "1") return null;
  if (await hasMoneyInPlay(reader.id)) return { errors: { form: getPostText(locale).errors.money } };
  await forgetReader(reader.id);
  await closeSession();
  redirect(`/${locale}`);
}

/* ---------- Жазба ---------- */

export async function savePostAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  const number = numberOf(form);
  const reader = await requireReader(locale, number ? `/${locale}/kabinet/${number}/tuzetu` : `/${locale}/jazba-beru`);
  const e = getPostText(locale).errors;
  const values = strings(form);

  let photos: unknown = [];
  try {
    photos = JSON.parse(values.photos || "[]");
  } catch {
    return { errors: { photos: e.photos }, values };
  }
  const parsed = postInput.safeParse({ ...values, photos, video: values.video || null });
  if (!parsed.success) {
    const errors: NonNullable<SiteFormState>["errors"] = { form: e.form };
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]) as PostErrorKey;
      if (key in e) errors[key] ??= e[key as ErrorKey];
    }
    return { errors, values };
  }
  if (parsed.data.price === null && values.priceKind === "fixed" && values.price?.trim()) return { errors: { price: e.price }, values };
  if (await limited(`save:${reader.id}`, 30, 60)) return { errors: { form: e.throttled }, values };

  let saved = number;
  try {
    if (number) await updatePost(reader, number, parsed.data);
    else saved = await createPost(reader, parsed.data);
  } catch (error) {
    if (error instanceof PostError) return { errors: { form: e[error.reason] }, values };
    // Написанное не теряем: форма остаётся заполненной, подробности – в журнале сервера.
    console.error("Жазба сақталмады:", error);
    return { errors: { form: e.unexpected }, values };
  }
  redirect(`/${locale}/kabinet/${saved}`);
}

export async function replyAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  const number = numberOf(form);
  const reader = await requireReader(locale, `/${locale}/kabinet/${number}`);
  const t = getPostText(locale);
  const message = (form.get("call") === "1" ? t.callEditorText : String(form.get("message") ?? "")).trim().slice(0, 1000);
  if (!message) return { errors: { message: t.errors.message } };
  if (await limited(`reply:${reader.id}`, 20, 10)) return { errors: { message: t.errors.throttled }, values: { message } };
  try {
    await sendReply(reader, number, message);
  } catch (error) {
    if (error instanceof PostError) return { errors: { message: t.errors.state } };
    throw error;
  }
  revalidatePath(`/${locale}/kabinet/${number}`);
  return { done: true };
}

export async function removePostAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const number = numberOf(form);
  await removeMine(await requireReader(locale, `/${locale}/kabinet/${number}`), number);
  redirect(`/${locale}/kabinet`);
}

export async function renewPostAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const number = numberOf(form);
  const reader = await requireReader(locale, `/${locale}/kabinet/${number}`);
  try {
    if (!(await limited(`save:${reader.id}`, 30, 60))) await renewFree(reader, number);
  } catch (error) {
    // Нажали дважды: объявление уже на проверке, показываем его как есть.
    if (!(error instanceof PostError)) throw error;
  }
  redirect(`/${locale}/kabinet/${number}`);
}

/* ---------- Төлем ---------- */

export async function payAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  const reader = await requireReader(locale, `/${locale}/kabinet`);
  const e = getPostText(locale).errors;
  const postId = String(form.get("postId"));
  if (!isUuid(postId)) return { errors: { form: e.state } };
  if (await limited(`pay:${reader.id}`, 12, 15)) return { errors: { form: e.throttled } };
  let id: string;
  try {
    const order = await createOrder(reader, postId, String(form.get("term")), form.get("method") === "kaspi" ? "kaspi" : "halyk");
    id = order.id;
  } catch (error) {
    if (error instanceof PayError) return { errors: { form: e[error.reason] } };
    throw error;
  }
  redirect(`/${locale}/tolem/${id}`);
}

export async function claimPaidAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const id = String(form.get("id"));
  if (!isUuid(id)) return;
  await claimPaid(await requireReader(locale, `/${locale}/tolem/${id}`), id);
  revalidatePath(`/${locale}/tolem/${id}`);
}

export async function testPayAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const id = String(form.get("id"));
  if (!isUuid(id)) return;
  await payInTestMode(await requireReader(locale, `/${locale}/tolem/${id}`), id);
  revalidatePath(`/${locale}/tolem/${id}`);
}

/* ---------- Бәріне ашық әрекеттер ---------- */

export async function revealPhoneAction(number: number): Promise<{ phone: string } | { error: "limit" | "none" }> {
  if (!isNumber(number)) return { error: "none" };
  if (await limited(`phone:${await clientIp()}`, 40, 60)) return { error: "limit" };
  const phone = await revealPhone(number);
  return phone ? { phone } : { error: "none" };
}

export async function reportAction(number: number, reason: string): Promise<boolean> {
  if (!isNumber(number) || typeof reason !== "string" || !reason.trim() || (await limited(`report:${await clientIp()}`, 5, 60))) return false;
  await reportPost(number, reason.trim());
  return true;
}

export async function letterAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const e = getPostText(localeOf(form)).errors;
  const values = strings(form);
  // Скрытое поле заполняют только программы-спамеры.
  if (values.website) return { done: true };
  const parsed = letterInput.safeParse(values);
  if (!parsed.success) return { errors: { form: e.form }, values };
  if (await limited(`letter:${await clientIp()}`, 6, 60)) return { errors: { form: e.throttled }, values };
  let photo: string | null = null;
  const file = form.get("photo");
  if (file instanceof File && file.size > 0) {
    try {
      photo = await saveImage(file);
    } catch (error) {
      if (error instanceof MediaError) return { errors: { form: e.photos }, values };
      throw error;
    }
  }
  await saveLetter(parsed.data, photo);
  return { done: true };
}
