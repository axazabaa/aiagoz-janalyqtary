"use client";

import { useActionState } from "react";
import { saveSettingsAction } from "@/app/(desk)/redaksia/post-actions";
import type { DeskSettings } from "@/server/settings";
import { Check, Field, FormError, Submit } from "./fields";

type Price = { term: string; name: string; amount: number };

export function SettingsForm({ settings, prices, aiReady }: { settings: DeskSettings; prices: Price[]; aiReady: boolean }) {
  const [state, action] = useActionState(saveSettingsAction, null);
  return (
    <form action={action} className="space-y-8 bg-white p-5 sm:p-7">
      <FormError state={state} />
      <section>
        <h2 className="head mb-3 text-[1.5rem]">Жазба бағасы, теңге</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {prices.map((price) => (
            <Field key={price.term} name={`price-${price.term}`} label={price.name} state={state} initial={String(price.amount)} required />
          ))}
        </div>
      </section>
      <section>
        <h2 className="head mb-3 text-[1.5rem]">Kaspi Pay</h2>
        <Field name="kaspiLink" label="Төлем сілтемесі" type="url" state={state} initial={settings.kaspiLink} hint="Kaspi Pay қосымшасында: «Қашықтан төлеу», «Төлем сілтемесі». Бос қалдырсаңыз, бұл тәсіл көрінбейді." />
      </section>
      <section>
        <h2 className="head mb-1 text-[1.5rem]">Тексеру</h2>
        <Check name="autoApprove" label="Ескертуі жоқ жазба редакторсыз бірден төлемге өтсін" state={state} initial={settings.autoApprove} />
        <p className="text-[0.9375rem] text-soft">
          {aiReady ? "Күмәнді жазба бәрібір редакторға келеді." : "ИИ қосылмағанда суреті бар жазба бәрібір редакторға келеді: ереже суретті көрмейді."}
        </p>
      </section>
      <Submit>Сақтау</Submit>
    </form>
  );
}