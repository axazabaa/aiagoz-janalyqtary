"use client";

import { useActionState } from "react";
import { saveIssueAction } from "@/app/(desk)/redaksia/actions";
import type { Issue } from "@/server/db/schema";
import { Field, FormError, ImageField, Submit } from "./fields";

/** next – номера, которые логично идут после последнего выпуска. Их можно исправить. */
export function IssueForm({ issue, next }: { issue: Issue | null; next: { number: number; totalNumber: number; publishedOn: string } }) {
  const [state, action] = useActionState(saveIssueAction, null);
  return (
    <form action={action} className="max-w-3xl space-y-5 bg-white p-5 sm:p-7">
      <FormError state={state} />
      <input type="hidden" name="id" value={issue?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field name="number" label="Жылдағы нөмірі" state={state} initial={String(issue?.number ?? next.number)} required hint="Мысалы: 53" />
        <Field name="totalNumber" label="Жалпы нөмірі" state={state} initial={String(issue?.totalNumber ?? next.totalNumber)} required hint="Газет бетінде жақшада тұрады: 11050" />
        <Field name="publishedOn" label="Шыққан күні" type="date" state={state} initial={issue?.publishedOn ?? next.publishedOn} required />
      </div>
      <ImageField name="cover" label="Бірінші беттің суреті" state={state} initial={issue?.cover} />
      <Submit>Сақтау</Submit>
    </form>
  );
}
