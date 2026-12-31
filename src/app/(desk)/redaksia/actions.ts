"use server";

import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { slugify } from "@/lib/slug";
import { saveAd } from "@/server/ads";
import { saveArticle, setArticleStatus, SlugTakenError } from "@/server/articles";
import { ForbiddenError } from "@/server/auth/permissions";
import { requireUser, signIn, signOut } from "@/server/auth/session";
import { savePlace } from "@/server/directory";
import { MediaError, saveImage } from "@/server/media";
import { adInput, articleInput, placeInput, signInInput } from "@/server/validation";

/** values возвращаются в форму, чтобы при ошибке ничего не пришлось набирать заново. */
export type FormState = { errors?: Record<string, string>; values?: Record<string, string> } | null;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const textValues = (form: FormData): Record<string, string> =>
  Object.fromEntries(
    [...form.entries()].filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );

function zodErrors(error: ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
  return errors;
}

/** Ожидаемые ошибки показываем в форме, неожиданные пробрасываем дальше. */
function knownError(error: unknown): string {
  if (error instanceof ForbiddenError || error instanceof MediaError) return error.message;
  throw error;
}

const idFrom = (form: FormData): number | null => {
  const id = Number(form.get("id"));
  return Number.isInteger(id) && id > 0 ? id : null;
};

/** Новый файл важнее старого пути; галочка «убрать» очищает снимок. */
async function imageFrom(form: FormData, field: string): Promise<string> {
  const file = form.get(`${field}File`);
  if (file instanceof File && file.size > 0) return saveImage(file);
  return form.get(`${field}Remove`) === "on" ? "" : String(form.get(field) ?? "");
}

export async function signInAction(_state: FormState, form: FormData): Promise<FormState> {
  const parsed = signInInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: { form: "Пошта мен құпиясөзді жазыңыз." } };
  const result = await signIn(parsed.data.email, parsed.data.password);
  if (result === "throttled") {
    return { errors: { form: "Тым көп әрекет жасалды. 15 минуттан кейін қайталаңыз." } };
  }
  if (result === "invalid") {
    return { errors: { form: "Пошта немесе құпиясөз қате." }, values: { email: parsed.data.email } };
  }
  redirect("/redaksia");
}

export async function signOutAction(): Promise<void> {
  await signOut();
  redirect("/redaksia/kiru");
}

export async function saveArticleAction(_state: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = textValues(form);
  const id = values.id && uuid.test(values.id) ? values.id : null;

  let savedId: string;
  try {
    const cover = await imageFrom(form, "cover");
    values.cover = cover;
    const parsed = articleInput.safeParse({
      ...values,
      slug: values.slug?.trim() || slugify(values.titleKk ?? ""),
      issueId: values.issueId || null,
      cover,
      isLead: values.isLead === "on",
      isPinned: values.isPinned === "on",
    });
    if (!parsed.success) return { errors: zodErrors(parsed.error), values };
    savedId = await saveArticle(user, id, parsed.data);
    if (values.intent === "publish") await setArticleStatus(user, savedId, "published");
  } catch (error) {
    if (error instanceof SlugTakenError) {
      return { errors: { slug: "Мұндай мекенжай бар. Басқасын жазыңыз." }, values };
    }
    return { errors: { form: knownError(error) }, values };
  }
  redirect(`/redaksia/maqala/${savedId}?saqtaldy=1`);
}

export async function setStatusAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(form.get("id"));
  const status = String(form.get("status"));
  if (!uuid.test(id) || (status !== "draft" && status !== "published" && status !== "archived")) return;
  await setArticleStatus(user, id, status);
  redirect(`/redaksia/maqala/${id}?saqtaldy=1`);
}

export async function savePlaceAction(_state: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = textValues(form);
  const parsed = placeInput.safeParse({
    ...values,
    always: values.always === "on",
    isActive: values.isActive === "on",
  });
  if (!parsed.success) return { errors: zodErrors(parsed.error), values };
  try {
    await savePlace(user, idFrom(form), parsed.data);
  } catch (error) {
    return { errors: { form: knownError(error) }, values };
  }
  redirect("/redaksia/anyqtamalyq?saqtaldy=1");
}

export async function saveAdAction(_state: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = textValues(form);
  try {
    values.image = await imageFrom(form, "image");
    const parsed = adInput.safeParse({ ...values, isActive: values.isActive === "on" });
    if (!parsed.success) return { errors: zodErrors(parsed.error), values };
    await saveAd(user, idFrom(form), parsed.data);
  } catch (error) {
    return { errors: { form: knownError(error) }, values };
  }
  redirect("/redaksia/jarnama?saqtaldy=1");
}
