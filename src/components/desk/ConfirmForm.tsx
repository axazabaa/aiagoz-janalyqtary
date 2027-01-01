"use client";

import { useState } from "react";
import { Submit } from "./fields";

/** Действие, которое нельзя отменить: сначала спрашивает, потом выполняет. */
export function ConfirmForm({ action, fields, label, question, sure }: { action: (form: FormData) => Promise<void>; fields: Record<string, string>; label: string; question: string; sure: string }) {
  const [asking, setAsking] = useState(false);
  const link = "min-h-11 font-semibold underline underline-offset-4";
  if (!asking) return <button type="button" onClick={() => setAsking(true)} className={`${link} text-al`}>{label}</button>;
  return (
    <form action={action} className="my-2 w-full space-y-2 bg-[#fdeced] p-4">
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <p>{question}</p>
      <p className="flex flex-wrap items-center gap-4">
        <Submit>{sure}</Submit>
        <button type="button" onClick={() => setAsking(false)} className={`${link} text-kok`}>Жоқ, қалсын</button>
      </p>
    </form>
  );
}
