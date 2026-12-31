"use client";

import { useActionState } from "react";
import { saveAdAction } from "@/app/(desk)/redaksia/actions";
import type { Ad } from "@/server/db/schema";
import { Check, Field, FormError, ImageField, Submit } from "./fields";
import { SLOT_LABELS } from "./slots";

export function AdForm({ ad }: { ad: Ad | null }) {
  const [state, action] = useActionState(saveAdAction, null);
  return (
    <form action={action} className="max-w-3xl space-y-5 bg-white p-5 sm:p-7">
      <FormError state={state} />
      <input type="hidden" name="id" value={ad?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="advertiser" label="Жарнама беруші" state={state} initial={ad?.advertiser} required hint="Оқырманға көрінбейді." />
        <Field name="slot" label="Орны" state={state} initial={ad?.slot ?? "home_wide"} options={Object.entries(SLOT_LABELS).map(([value, label]) => ({ value, label }))} />
        <Field name="titleKk" label="Тақырыбы" state={state} initial={ad?.titleKk} required />
        <Field name="titleRu" label="Тақырыбы, орысша" state={state} initial={ad?.titleRu} />
        <Field name="textKk" label="Мәтіні" state={state} initial={ad?.textKk} rows={3} />
        <Field name="textRu" label="Мәтіні, орысша" state={state} initial={ad?.textRu} rows={3} />
        <Field name="startsOn" label="Басталады" type="date" state={state} initial={ad?.startsOn} required />
        <Field name="endsOn" label="Аяқталады" type="date" state={state} initial={ad?.endsOn} required hint="Осы күннен кейін өзі түседі." />
        <Field name="url" label="Сілтемесі" type="url" state={state} initial={ad?.url} hint="https:// деп басталады. Бос қалдыруға болады." className="sm:col-span-2" />
      </div>
      <ImageField name="image" label="Сурет" state={state} initial={ad?.image} />
      <Check name="isActive" label="Көрсетуге рұқсат" state={state} initial={ad?.isActive ?? true} />
      <Submit>Сақтау</Submit>
    </form>
  );
}
