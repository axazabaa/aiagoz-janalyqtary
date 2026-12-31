"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { setLetterDone } from "@/server/letters";
import { confirmOrder, declineOrder, refundOrder } from "@/server/payments/orders";
import { type Decision, decide, removeSamples, setReaderBlocked } from "@/server/posts/posts";
import { kaspiLinkInput, listPrices, saveSettings } from "@/server/settings";
import type { FormState } from "./actions";

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const DECISIONS: Decision[] = ["approve", "ask", "reject", "remove"];

export async function decideAction(_state: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const number = Number(form.get("number"));
  const decision = String(form.get("decision")) as Decision;
  const message = String(form.get("message") ?? "").trim().slice(0, 1000);
  if (!Number.isInteger(number) || !DECISIONS.includes(decision)) return null;
  if (decision !== "approve" && !message) {
    return { errors: { message: "Авторға не дұрыс емес екенін жазыңыз." } };
  }
  await decide(user, number, decision, message);
  redirect(`/redaksia/jazbalar/${number}?saqtaldy=1`);
}

export async function blockReaderAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(form.get("readerId"));
  if (uuid.test(id)) await setReaderBlocked(user, id, form.get("blocked") === "1");
  revalidatePath("/redaksia/jazbalar", "layout");
}

export async function removeSamplesAction(): Promise<void> {
  await removeSamples(await requireUser());
  redirect("/redaksia/jazbalar?saqtaldy=1");
}

export async function orderAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(form.get("id"));
  if (!uuid.test(id)) return;
  const action = String(form.get("action"));
  let result = "1";
  if (action === "confirm") await confirmOrder(user, id);
  else if (action === "decline") await declineOrder(user, id);
  else if (action === "refund" && (await refundOrder(user, id)) === "bank_error") result = "bank";
  redirect(`/redaksia/tolemder?saqtaldy=${result}`);
}

export async function letterDoneAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = Number(form.get("id"));
  if (Number.isInteger(id)) await setLetterDone(user, id, form.get("done") === "1");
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