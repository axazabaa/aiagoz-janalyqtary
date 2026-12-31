"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { normalizePhone } from "@/lib/phone";
import { isLocale, type Locale } from "@/lib/time";
import { getPostText, type PostText } from "@/i18n/posts";
import { letterInput, saveLetter } from "@/server/letters";
import { limited } from "@/server/limits";
import { MediaError, saveImage } from "@/server/media";
import { claimPaid, createOrder, PayError, payInTestMode } from "@/server/payments/orders";
import { createPost, PostError, removeMine, reportPost, revealPhone, sendReply, updatePost } from "@/server/posts/posts";
import { type PostErrorKey, postInput } from "@/server/posts/validation";
import { confirmCode, requestCode } from "@/server/reader/account";
import { clientIp, closeSession, requireReader, safeNext, startSession } from "@/server/reader/session";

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
const numberOf = (form: FormData): number => {
  const value = Number(form.get("number"));
  return Number.isInteger(value) && value > 0 ? value : 0;
};
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const strings = (form: FormData): Record<string, string> =>
  Object.fromEntries([...form.entries()].filter((entry): entry is [string, string] => typeof entry[1] === "string"));

/* ---------- Кабинетке кіру ---------- */

export async function loginAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  const e = getPostText(locale).errors;
  const values = strings(form);
  const phone = normalizePhone(values.phone ?? "");
  if (!phone) return { errors: { phone: e.phone }, values };

  if (values.step !== "code") {
    if (values.consent !== "on") return { errors: { consent: e.consent }, values };
    const result = await requestCode(phone, await clientIp());
    if (result.state === "sent") return { step: "code", phone };
    if (result.state === "test") return { step: "code", phone, testCode: result.code };
    return { errors: { form: e[result.state] }, values };
  }

  const code = (values.code ?? "").replace(/\D/g, "");
  const session = (await limited(`login:${await clientIp()}`, 30, 15)) ? null : await confirmCode(phone, code);
  if (!session) return { step: "code", phone, errors: { code: e.code }, testCode: undefined };
  await startSession(session.token);
  redirect(safeNext(values.next, `/${locale}/kabinet`));
}

export async function signOutReaderAction(form: FormData): Promise<void> {
  await closeSession();
  redirect(`/${localeOf(form)}/jazbalar`);
}

/* ---------- Жазба ---------- */

export async function savePostAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  const number = numberOf(form);
  const reader = await requireReader(locale, `/${locale}/jazba-beru`);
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

  let saved = number;
  try {
    if (number) await updatePost(reader, number, parsed.data);
    else saved = await createPost(reader, parsed.data);
  } catch (error) {
    if (error instanceof PostError) return { errors: { form: e[error.reason] }, values };
    throw error;
  }
  redirect(`/${locale}/kabinet/${saved}`);
}

export async function replyAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  const number = numberOf(form);
  const reader = await requireReader(locale, `/${locale}/kabinet/${number}`);
  const e = getPostText(locale).errors;
  const message = String(form.get("message") ?? "").trim().slice(0, 1000);
  if (!message) return { errors: { message: e.message } };
  if (await limited(`reply:${reader.id}`, 20, 10)) return { errors: { message: e.throttled }, values: { message } };
  try {
    await sendReply(reader, number, message);
  } catch (error) {
    if (error instanceof PostError) return { errors: { message: e.state } };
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

/* ---------- Төлем ---------- */

export async function payAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  const reader = await requireReader(locale, `/${locale}/kabinet`);
  const e = getPostText(locale).errors;
  const postId = String(form.get("postId"));
  if (!uuid.test(postId)) return { errors: { form: e.state } };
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
  if (!uuid.test(id)) return;
  await claimPaid(await requireReader(locale, `/${locale}/tolem/${id}`), id);
  revalidatePath(`/${locale}/tolem/${id}`);
}

export async function testPayAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const id = String(form.get("id"));
  if (!uuid.test(id)) return;
  await payInTestMode(await requireReader(locale, `/${locale}/tolem/${id}`), id);
  revalidatePath(`/${locale}/tolem/${id}`);
}

/* ---------- Бәріне ашық әрекеттер ---------- */

export async function revealPhoneAction(number: number): Promise<string | null> {
  if (!Number.isInteger(number) || (await limited(`phone:${await clientIp()}`, 40, 60))) return null;
  return revealPhone(number);
}

export async function reportAction(number: number, reason: string): Promise<boolean> {
  if (!Number.isInteger(number) || !reason.trim() || (await limited(`report:${await clientIp()}`, 5, 60))) return false;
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
