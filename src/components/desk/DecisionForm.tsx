"use client";

import { useActionState } from "react";
import { decideAction } from "@/app/(desk)/redaksia/post-actions";
import { Field, Submit } from "./fields";

type Props = {
  number: number;
  /** Версия объявления на экране: если автор её изменит, решение не сохранится. */
  seen: number;
  live: boolean;
  closed: boolean;
  /** Одобрено раньше, ждёт оплаты: одобрять ещё раз не нужно. */
  approved: boolean;
};

export function DecisionForm({ number, seen, live, closed, approved }: Props) {
  const [state, action] = useActionState(decideAction, null);
  return (
    <form action={action} className="space-y-3 bg-white p-5">
      <h2 className="font-bold">Шешім</h2>
      <input type="hidden" name="number" value={number} />
      <input type="hidden" name="seen" value={seen} />
      {!approved && (
        <Submit name="decision" value="approve" className="button w-full bg-jasyl! hover:bg-[#005c3b]!">
          {live ? "Бәрі дұрыс, сайтта қалсын" : closed ? "Қайта мақұлдау" : "Мақұлдау"}
        </Submit>
      )}
      <Field name="message" label="Авторға хабар" state={state} rows={3} hint="Мақұлдаудан басқа шешімде міндетті." />
      <Submit name="decision" value="reply" className="button button-quiet w-full">Тек жауап жазу</Submit>
      <Submit name="decision" value="ask" className="button button-quiet w-full">Түзетуге қайтару</Submit>
      {!closed && (
        <Submit name="decision" value={live ? "remove" : "reject"} className="min-h-11 w-full font-bold text-al underline underline-offset-4">
          {live ? "Сайттан алу" : "Қабылдамау"}
        </Submit>
      )}
      {live && <p className="text-[0.9375rem] text-soft">«Түзетуге қайтару» жазбаны сайттан уақытша алады, төленген мерзім жоғалмайды.</p>}
    </form>
  );
}
