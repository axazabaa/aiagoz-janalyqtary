"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { isUuid } from "@/lib/ids";
import { slugify } from "@/lib/slug";
import { saveAd } from "@/server/ads";
import { saveArticle, setArticleStatus, SlugTakenError, StaleError } from "@/server/articles";
import { ForbiddenError } from "@/server/auth/permissions";
import { endOtherSessions, requireUser, signIn, signOut } from "@/server/auth/session";
import type { Role } from "@/server/db/schema";
import { savePlace } from "@/server/directory";
import { IssueTakenError, saveIssue } from "@/server/issues";
import { limited } from "@/server/limits";
import { MediaError, saveImage } from "@/server/media";
import { addStaff, changeOwnPassword, changeStaff, resetPassword, StaffError } from "@/server/staff";
import { adInput, articleInput, issueInput, passwordInput, placeInput, signInInput, staffInput } from "@/server/validation";

/** values возвращаются в форму, чтобы при ошибке ничего не пришлось набирать заново. */
export type FormState = {
  errors?: Record<string, string>;
  values?: Record<string, string>;
  /** Новый пароль сотрудника: показывается один раз и нигде не хранится. */
  secret?: { email: string; password: string };
  done?: boolean;
} | null;

const textValues = (form: FormData): Record<string, string> =>
  Object.fromEntries(
    [...form.entries()].filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );

function zodErrors(error: ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
  return errors;
}

const STAFF_ERRORS = {
  last: "Бұл – жалғыз әкімші. Алдымен басқа әкімші тағайындаңыз.",
  self: "Өз рөліңіз бен кіру құқығыңызды өзгерте алмайсыз.",
  taken: "Бұл поштамен қызметкер тіркелген.",
  password: "Қазіргі құпиясөз қате.",
};

/** Ожидаемые ошибки показываем в форме, неожиданные пробрасываем дальше. */
function knownError(error: unknown): string {
  if (error instanceof ForbiddenError || error instanceof MediaError) return error.message;
  if (error instanceof StaffError) return STAFF_ERRORS[error.reason];
  throw error;
}

const idFrom = (form: FormData): number | null => {
  const id = Number(form.get("id"));
  return Number.isInteger(id) && id > 0 && id < 2_000_000_000 ? id : null;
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
  const id = isUuid(values.id) ? values.id : null;
  const seen = Number(values.seen) || undefined;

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
    savedId = await saveArticle(user, id, parsed.data, seen);
    if (values.intent === "publish") await setArticleStatus(user, savedId, "published");
  } catch (error) {
    if (error instanceof SlugTakenError) {
      return { errors: { slug: "Мұндай мекенжай бар. Басқасын жазыңыз." }, values };
    }
    if (error instanceof StaleError) {
      return { errors: { form: "Сіз жазып жатқанда мақаланы басқа адам өзгертіп қойды. Өз мәтініңізді көшіріп алып, бетті жаңартыңыз." }, values };
    }
    return { errors: { form: knownError(error) }, values };
  }
  redirect(`/redaksia/maqala/${savedId}?saqtaldy=1`);
}

export async function setStatusAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(form.get("id"));
  const status = String(form.get("status"));
  if (!isUuid(id) || (status !== "draft" && status !== "published" && status !== "archived")) return;
  await setArticleStatus(user, id, status);
  redirect(`/redaksia/maqala/${id}?saqtaldy=1`);
}

/** Снимок внутрь текста статьи: возвращает путь, строку с подписью вставляет сама форма. */
export async function uploadPhotoAction(form: FormData): Promise<{ path: string } | { error: string }> {
  const user = await requireUser();
  if (await limited(`desk-upload:${user.id}`, 200, 60)) return { error: "Тым көп сурет жүктелді. Сәл кейінірек қайталаңыз." };
  const file = form.get("photo");
  if (!(file instanceof File) || !file.size) return { error: "Сурет таңдалмады." };
  try {
    return { path: await saveImage(file) };
  } catch (error) {
    return { error: knownError(error) };
  }
}

export async function saveIssueAction(_state: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = textValues(form);
  try {
    values.cover = await imageFrom(form, "cover");
    const parsed = issueInput.safeParse(values);
    if (!parsed.success) return { errors: zodErrors(parsed.error), values };
    await saveIssue(user, idFrom(form), parsed.data);
  } catch (error) {
    if (error instanceof IssueTakenError) return { errors: { form: "Мұндай нөмір бар. Жылдағы және жалпы нөмірін тексеріңіз." }, values };
    return { errors: { form: knownError(error) }, values };
  }
  redirect("/redaksia/nomirler?saqtaldy=1");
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

/* ---------- Қызметкерлер ---------- */

export async function addStaffAction(_state: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = textValues(form);
  const parsed = staffInput.safeParse(values);
  if (!parsed.success) return { errors: zodErrors(parsed.error), values };
  try {
    const secret = await addStaff(user, parsed.data);
    revalidatePath("/redaksia/qyzmetkerler");
    return { secret };
  } catch (error) {
    return { errors: { form: knownError(error) }, values };
  }
}

const ROLES: readonly string[] = ["author", "editor", "admin"] satisfies Role[];

export async function changeStaffAction(_state: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const id = String(form.get("id"));
  const role = String(form.get("role"));
  const active = form.get("active");
  if (!isUuid(id)) return null;
  try {
    if (form.get("reset") === "1") return { secret: await resetPassword(user, id) };
    // Кнопки роли и доступа стоят в одной форме, но каждая меняет только своё.
    await changeStaff(user, id, active === "1" || active === "0" ? { isActive: active === "1" } : { role: ROLES.includes(role) ? (role as Role) : undefined });
  } catch (error) {
    return { errors: { form: knownError(error) } };
  }
  redirect("/redaksia/qyzmetkerler?saqtaldy=1");
}

export async function changePasswordAction(_state: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = passwordInput.safeParse(textValues(form));
  if (!parsed.success) return { errors: zodErrors(parsed.error) };
  if (await limited(`password:${user.id}`, 8, 15)) return { errors: { form: "Тым көп әрекет жасалды. 15 минуттан кейін қайталаңыз." } };
  try {
    await changeOwnPassword(user, parsed.data.current, parsed.data.next);
  } catch (error) {
    return { errors: { current: knownError(error) } };
  }
  await endOtherSessions(user.id);
  return { done: true };
}
