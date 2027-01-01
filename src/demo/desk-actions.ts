import type { FormState } from "@/app/(desk)/redaksia/actions";
import { DEMO_FROM } from "@/lib/demo";
import type { Decision } from "@/lib/post-flow";
import { decide, decline, forget, refund, settle } from "./flow";
import { go, notify } from "./go";
import { change, read } from "./store";

/*
 * Решения редактора без сервера. Сборка показательной версии подставляет этот файл
 * вместо app/(desk)/redaksia/post-actions.ts, см. next.config.ts.
 */

export async function decideAction(_state: FormState, form: FormData): Promise<FormState> {
  const number = Number(form.get("number"));
  const decision = String(form.get("decision")) as Decision;
  const message = String(form.get("message") ?? "").trim().slice(0, 1000);
  if (decision !== "approve" && !message) {
    return { errors: { message: decision === "reply" ? "Жауабыңызды жазыңыз." : "Авторға не дұрыс емес екенін жазыңыз." } };
  }
  // Образцы ленты готовы заранее, решения по ним хранить негде.
  if (number <= DEMO_FROM) {
    notify();
    return null;
  }
  const result = change((data) => decide(data, number, decision, message, Number(form.get("seen"))));
  return go(`/redaksia/jazbalar?jazba=${number}&saqtaldy=${result === "done" ? "1" : result}`);
}

export async function blockReaderAction(form: FormData): Promise<void> {
  change((data) => {
    const reader = data.readers.find((item) => item.id === form.get("readerId"));
    if (reader) reader.isBlocked = form.get("blocked") === "1";
  });
}

export async function forgetReaderAction(form: FormData): Promise<void> {
  const id = String(form.get("readerId"));
  if (read().orders.some((order) => order.readerId === id && (order.status === "claimed" || order.status === "refund_due"))) return go("/redaksia/tolemder?saqtaldy=money");
  change((data) => forget(data, id));
  return go("/redaksia/jazbalar?kui=all&saqtaldy=1");
}

export async function removeSamplesAction(): Promise<void> {
  change((data) => { data.samples = false; });
  return go("/redaksia/jazbalar?saqtaldy=1");
}

export async function orderAction(form: FormData): Promise<void> {
  const id = String(form.get("id"));
  const action = String(form.get("action"));
  const done = change((data) => {
    if (action === "decline") return decline(data, id);
    if (action === "refund") return refund(data, id);
    const order = data.orders.find((item) => item.id === id);
    if (!order || order.method !== "kaspi" || !["claimed", "waiting", "expired"].includes(order.status)) return false;
    settle(data, id);
    return true;
  });
  return go(`/redaksia/tolemder?saqtaldy=${done ? "1" : "state"}`);
}

export async function letterDoneAction(form: FormData): Promise<void> {
  change((data) => {
    const letter = data.letters.find((item) => item.id === Number(form.get("id")));
    if (letter) letter.doneAt = form.get("done") === "1" ? new Date() : null;
  });
}

export async function letterDeleteAction(form: FormData): Promise<void> {
  change((data) => { data.letters = data.letters.filter((item) => item.id !== Number(form.get("id"))); });
}

export async function saveSettingsAction(): Promise<FormState> {
  notify();
  return null;
}
