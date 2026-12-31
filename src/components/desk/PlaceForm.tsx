"use client";

import { useActionState } from "react";
import { savePlaceAction } from "@/app/(desk)/redaksia/actions";
import type { Place } from "@/server/db/schema";
import { Check, Field, FormError, Submit } from "./fields";

export function PlaceForm({ place }: { place: Place | null }) {
  const [state, action] = useActionState(savePlaceAction, null);
  const usual = place?.hours?.["*"];
  const [opens, closes] = Array.isArray(usual) ? usual : ["", ""];
  return (
    <form action={action} className="max-w-3xl space-y-5 bg-white p-5 sm:p-7">
      <FormError state={state} />
      <input type="hidden" name="id" value={place?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="name" label="Атауы" state={state} initial={place?.name} required />
        <Field name="kind" label="Бөлімі" state={state} initial={place?.kind ?? "food"} options={[{ value: "food", label: "Тамақтанатын жер" }, { value: "mosque", label: "Мешіт" }]} />
        <Field name="typeKk" label="Түрі" state={state} initial={place?.typeKk} hint="Мысалы: кафе, асхана" />
        <Field name="typeRu" label="Түрі, орысша" state={state} initial={place?.typeRu} />
        <Field name="addressKk" label="Мекенжайы" state={state} initial={place?.addressKk} required />
        <Field name="addressRu" label="Мекенжайы, орысша" state={state} initial={place?.addressRu} required />
        <Field name="phone" label="Телефоны" type="tel" state={state} initial={place?.phone} className="sm:col-span-2" />
        <Field name="opens" label="Ашылады" type="time" state={state} initial={opens} />
        <Field name="closes" label="Жабылады" type="time" state={state} initial={closes} hint="Түннен кейін жабылса да осылай жазыңыз: 02:00" />
      </div>
      <div>
        <Check name="always" label="Тәулік бойы ашық" state={state} initial={Boolean(place?.hours?.always)} />
        <Check name="isActive" label="Сайтта көрсету" state={state} initial={place?.isActive ?? true} />
      </div>
      <Submit>Сақтау</Submit>
    </form>
  );
}
