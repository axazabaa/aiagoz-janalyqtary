import type { SiteFormState } from "@/app/(site)/[locale]/actions";
import { getPostText, type PostText } from "@/i18n/posts";
import { BASE } from "@/lib/demo";
import { normalizePhone } from "@/lib/phone";
import { isLive } from "@/lib/post-flow";
import { postLinks } from "@/lib/post-links";
import { safeNext } from "@/lib/safe-next";
import { isLocale, type Locale } from "@/lib/time";
import type { Reader } from "@/server/db/schema-posts";
import { type PostErrorKey, postInput } from "@/server/posts/validation";
import { addPost, answer, bill, editPost, forget, renew, settle, withdraw } from "./flow";
import { go } from "./go";
import { toDataUrl } from "./photo";
import { change, read, readerOf } from "./store";

/*
 * Те же действия, что в app/(site)/[locale]/actions.ts, но без сервера. Сборка показательной
 * версии подставляет этот файл вместо настоящего, см. next.config.ts.
 */

export type { SiteFormState };

const localeOf = (form: FormData): Locale => {
  const value = String(form.get("locale"));
  return isLocale(value) ? value : "kk";
};
const numberOf = (form: FormData) => Number(form.get("number")) || 0;
const strings = (form: FormData): Record<string, string> =>
  Object.fromEntries([...form.entries()].filter((entry): entry is [string, string] => typeof entry[1] === "string"));

/** Кабинет открыт только тому, кто вошёл. */
const requireReader = async (locale: Locale): Promise<Reader> => readerOf(read()) ?? go(`/${locale}/kabinet/kiru`);

export async function loginAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  const e = getPostText(locale).errors;
  const values = strings(form);
  const phone = normalizePhone(values.phone ?? "");
  if (!phone) return { errors: { phone: e.phone }, values };
  if (values.consent !== "on") return { errors: { consent: e.consent }, values };

  if (values.step !== "code" || values.again === "1") {
    const code = String(100_000 + Math.floor(Math.random() * 900_000));
    change((data) => { data.code = code; });
    return { step: "code", phone, testCode: code };
  }
  const { code } = read();
  if (!code || (values.code ?? "").replace(/\D/g, "") !== code) return { step: "code", phone, testCode: code ?? undefined, errors: { code: e.code } };
  change((data) => {
    data.code = null;
    const known = data.readers.find((reader) => reader.phone === phone);
    const reader = known ?? { id: crypto.randomUUID(), phone, name: null, isBlocked: false, consentAt: new Date(), createdAt: new Date() };
    if (!known) data.readers.push(reader);
    data.me = reader.id;
  });
  return go(safeNext(values.next, `/${locale}/kabinet`));
}

export async function signOutReaderAction(form: FormData): Promise<void> {
  change((data) => { data.me = null; });
  return go(`/${localeOf(form)}/jazbalar`);
}

export async function forgetMeAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  const reader = await requireReader(locale);
  change((data) => forget(data, reader.id));
  return go(`/${locale}`);
}

export async function savePostAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  const number = numberOf(form);
  const reader = await requireReader(locale);
  const e = getPostText(locale).errors;
  const values = strings(form);
  // Снимки лежат прямо в форме: загружать их некуда.
  const photos = (JSON.parse(values.photos || "[]") as string[]).slice(0, 5);
  const parsed = postInput.safeParse({ ...values, photos: [], video: null });
  if (!parsed.success) {
    const errors: NonNullable<SiteFormState>["errors"] = { form: e.form };
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]) as PostErrorKey;
      if (key in e) errors[key] ??= e[key as keyof PostText["errors"]] as string;
    }
    return { errors, values };
  }
  if (parsed.data.price === null && values.priceKind === "fixed" && values.price?.trim()) return { errors: { price: e.price }, values };

  const input = { ...parsed.data, photos };
  const saved = change((data) => (number ? (editPost(data, reader, number, input) ? number : 0) : addPost(data, reader, input).number));
  return saved ? go(postLinks(locale).mine(saved)) : { errors: { form: e.state }, values };
}

export async function replyAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  const t = getPostText(locale);
  const reader = await requireReader(locale);
  const message = (form.get("call") === "1" ? t.callEditorText : String(form.get("message") ?? "")).trim().slice(0, 1000);
  if (!message) return { errors: { message: t.errors.message } };
  return change((data) => answer(data, reader, numberOf(form), message)) ? { done: true } : { errors: { message: t.errors.state } };
}

export async function removePostAction(form: FormData): Promise<void> {
  const locale = localeOf(form);
  const reader = await requireReader(locale);
  change((data) => withdraw(data, reader, numberOf(form)));
  return go(`/${locale}/kabinet`);
}

export async function renewPostAction(form: FormData): Promise<void> {
  const reader = await requireReader(localeOf(form));
  change((data) => renew(data, reader, numberOf(form)));
}

export async function payAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const locale = localeOf(form);
  await requireReader(locale);
  const order = change((data) => bill(data, String(form.get("postId")), String(form.get("term")), form.get("method") === "kaspi" ? "kaspi" : "halyk", `${window.location.origin}${BASE}/${locale}`));
  return typeof order === "string" ? { errors: { form: getPostText(locale).errors[order] } } : go(postLinks(locale).order(order.id));
}

export async function claimPaidAction(form: FormData): Promise<void> {
  change((data) => {
    const order = data.orders.find((item) => item.id === form.get("id") && item.method === "kaspi");
    if (order && (order.status === "waiting" || order.status === "expired")) order.status = "claimed";
  });
}

export async function testPayAction(form: FormData): Promise<void> {
  change((data) => settle(data, String(form.get("id"))));
}

export async function revealPhoneAction(number: number): Promise<{ phone: string } | { error: "limit" | "none" }> {
  const phone = change((data) => {
    const post = data.posts.find((item) => item.number === number && isLive(item));
    if (post) post.phoneViews++;
    return post?.contactPhone;
  });
  return phone ? { phone } : { error: "none" };
}

export async function reportAction(number: number, reason: string): Promise<boolean> {
  change((data) => {
    const post = data.posts.find((item) => item.number === number);
    if (post) data.reports.push({ id: ++data.lastId, postId: post.id, reason: reason.trim().slice(0, 500), resolvedAt: null, createdAt: new Date() });
  });
  return true;
}

export async function letterAction(_state: SiteFormState, form: FormData): Promise<SiteFormState> {
  const values = strings(form);
  const kind = values.kind === "ad" || values.kind === "question" ? values.kind : "news";
  const [name, contact, text] = [values.name, values.contact, values.text].map((value) => (value ?? "").trim()) as [string, string, string];
  if (name.length < 2 || contact.length < 5 || text.length < 10) return { errors: { form: getPostText(localeOf(form)).errors.form }, values };
  const file = form.get("photo");
  const photo = file instanceof File && file.size > 0 ? await toDataUrl(file) : null;
  change((data) => { data.letters.push({ id: ++data.lastId, kind, name, contact, text, photo, doneAt: null, createdAt: new Date() }); });
  return { done: true };
}
