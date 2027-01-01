"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import type { Decision } from "@/lib/post-flow";
import { assertCan, isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { deleteLetter, setLetterDone } from "@/server/letters";
import { confirmOrder, declineOrder, hasMoneyInPlay, type OrderResult, refundOrder } from "@/server/payments/orders";
import { decide, removeSamples, setReaderBlocked } from "@/server/posts/posts";
import { forgetReader } from "@/server/reader/account";
import { kaspiLinkInput, listPrices, saveSettings } from "@/server/settings";
import type { FormState } from "./actions";

const DECISIONS: Decision[] = ["approve", "ask", "reject", "remove", "reply"];
const numberFrom = (form: FormData, name: string): number | null => {
  const value = Number(form.get(name));
  return Number.isInteger(value) && value > 0 && value < 2_000_000_000 ? value : null;
};

export async function decideAction(_state: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const number = numberFrom(form, "number");
  const decision = String(form.get("decision")) as Decision;
  const message = String(form.get("message") ?? "").trim().slice(0, 1000);
  if (!number || !DECISIONS.includes(decision)) return null;
  if (decision !== "approve" && !message) {
    return { errors: { message: decision === "reply" ? "Жауабыңызды жазыңыз." : "Авторға не дұрыс емес екенін жазыңыз." } };
  }
  const seen = Number(form.get("seen"));
  const result = await decide(user, number, decision, message, Number.isFinite(seen) && seen > 0 ? seen : undefined);
  redirect(`/redaksia/jazbalar/${number}?saqtaldy=${result === "done" ? "1" : result}`);
}

export async function blockReaderAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(form.get("readerId"));
  if (isUuid(id)) await setReaderBlocked(user, id, form.get("blocked") === "1");
  revalidatePath("/redaksia/jazbalar", "layout");
}

/** Читатель попросил стереть свои данные письмом или звонком. */
export async function forgetReaderAction(form: FormData): Promise<void> {
  const user = await requireUser();
  assertCan(isEditor(user));
  const id = String(form.get("readerId"));
  if (!isUuid(id)) return;
  if (await hasMoneyInPlay(id)) redirect("/redaksia/tolemder?saqtaldy=money");
  await forgetReader(id, user.id);
  redirect("/redaksia/jazbalar?kui=all&saqtaldy=1");
}

export async function removeSamplesAction(): Promise<void> {
  await removeSamples(await requireUser());
  redirect("/redaksia/jazbalar?saqtaldy=1");
}

export async function orderAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(form.get("id"));
  if (!isUuid(id)) return;
  const action = String(form.get("action"));
  const run: Record<string, (() => Promise<OrderResult>) | undefined> = {
    confirm: () => confirmOrder(user, id),
    decline: () => declineOrder(user, id),
    refund: () => refundOrder(user, id),
  };
  const result = (await run[action]?.()) ?? "state";
  redirect(`/redaksia/tolemder?saqtaldy=${result === "done" ? "1" : result}`);
}

export async function letterDoneAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = numberFrom(form, "id");
  if (id) await setLetterDone(user, id, form.get("done") === "1");
  revalidatePath("/redaksia/hattar");
}

export async function letterDeleteAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = numberFrom(form, "id");
  if (id) await deleteLetter(user, id);
  revalidatePath("/redaksia/hattar");
}

export async function saveSettingsAction(_state: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = Object.fromEntries([...form.entries()].filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  const errors: Record<string, string> = {};

  const amounts: Record<string, number> = {};
  for (const price of await listPrices()) {
    const amount = Number(String(values[`price-${price.term}`] ?? "").replace(/\s/g, ""));
    if (!Number.isInteger(amount) || amount < 10 || amount > 1_000_000) errors[`price-${price.term}`] = "10-нан 1 000 000 теңгеге дейін бүтін сан жазыңыз.";
    else amounts[price.term] = amount;
  }
  const kaspi = kaspiLinkInput.safeParse(values.kaspiLink ?? "");
  if (!kaspi.success) errors.kaspiLink = kaspi.error.issues[0]?.message ?? "Сілтеме қате.";
  if (Object.keys(errors).length || !kaspi.success) return { errors, values };

  await saveSettings(user, { autoApprove: values.autoApprove === "on", kaspiLink: kaspi.data }, amounts);
  redirect("/redaksia/baptau?saqtaldy=1");
}
