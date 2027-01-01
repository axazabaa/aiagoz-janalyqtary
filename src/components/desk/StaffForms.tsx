"use client";

import { useActionState, useState } from "react";
import { addStaffAction, changePasswordAction, changeStaffAction, type FormState } from "@/app/(desk)/redaksia/actions";
import { Field, FormError, Submit } from "./fields";

const ROLES = [
  { value: "author", label: "Автор: өз мақаласын жазады" },
  { value: "editor", label: "Редактор: бәрін жариялайды" },
  { value: "admin", label: "Әкімші: қызметкерлерді де басқарады" },
];

/** Пароль виден один раз: сайт хранит только его отпечаток и показать снова не сможет. */
function Secret({ secret }: { secret: NonNullable<NonNullable<FormState>["secret"]> }) {
  const [copied, setCopied] = useState(false);
  const text = `${secret.email}\n${secret.password}`;
  return (
    <div role="status" className="space-y-2 bg-[#d5efe2] p-4">
      <p className="font-semibold">Қызметкерге осы екі жолды беріңіз. Құпиясөз қайта көрсетілмейді.</p>
      <p className="font-mono text-lg break-all select-all">{secret.email}<br />{secret.password}</p>
      <button
        type="button"
        className="min-h-11 font-semibold text-kok underline underline-offset-4"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? "Көшірілді" : "Көшіру"}
      </button>
    </div>
  );
}

export function AddStaffForm() {
  const [state, action] = useActionState(addStaffAction, null);
  return (
    <form action={action} className="space-y-4 bg-white p-5 sm:p-6">
      <h2 className="head text-[1.5rem]">Қызметкер қосу</h2>
      <FormError state={state} />
      {state?.secret && <Secret secret={state.secret} />}
      <Field name="name" label="Аты-жөні" state={state} required />
      <Field name="email" label="Поштасы" type="email" state={state} required hint="Кіргенде осы поштаны жазады." />
      <Field name="role" label="Рөлі" state={state} initial="author" options={ROLES} />
      <Submit className="button w-full">Қосу</Submit>
    </form>
  );
}

export function StaffRow({ person, self }: { person: { id: string; name: string; email: string; role: string; isActive: boolean }; self: boolean }) {
  const [state, action] = useActionState(changeStaffAction, null);
  const [sure, setSure] = useState(false);
  return (
    <li className={`space-y-3 px-4 py-4 sm:px-5 ${person.isActive ? "" : "bg-[#f3f7fa]"}`}>
      <p>
        <span className="text-lg font-bold">{person.name}</span>
        {self && <span className="text-soft">, бұл сіз</span>}
        {!person.isActive && <span className="ml-3 rounded bg-[#e4e8ec] px-2.5 py-1 text-[0.9375rem] font-semibold">Кіре алмайды</span>}
        <span className="block text-[0.9375rem] text-soft">{person.email}</span>
      </p>
      <FormError state={state} />
      {state?.secret && <Secret secret={state.secret} />}
      {!self && (
        <form action={action} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="id" value={person.id} />
          <div>
            <label htmlFor={`role-${person.id}`} className="sr-only">Рөлі: {person.name}</label>
            <select id={`role-${person.id}`} name="role" defaultValue={person.role} className="field">
              {ROLES.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
            </select>
          </div>
          <Submit className="button button-quiet">Рөлін сақтау</Submit>
          <Submit name="reset" value="1" className="min-h-11 font-semibold text-kok underline underline-offset-4">Жаңа құпиясөз беру</Submit>
          {person.isActive ? (
            sure ? (
              <Submit name="active" value="0" className="min-h-11 font-semibold text-al underline underline-offset-4">Иә, кіруін жабу</Submit>
            ) : (
              <button type="button" onClick={() => setSure(true)} className="min-h-11 font-semibold text-al underline underline-offset-4">Кіруін жабу</button>
            )
          ) : (
            <Submit name="active" value="1" className="min-h-11 font-semibold text-jasyl underline underline-offset-4">Кіруін ашу</Submit>
          )}
        </form>
      )}
    </li>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePasswordAction, null);
  return (
    <form action={action} className="max-w-md space-y-4 bg-white p-5 sm:p-7">
      <h2 className="head text-[1.5rem]">Құпиясөзді ауыстыру</h2>
      {state?.done && <p role="status" className="rounded-md bg-jasyl px-4 py-3 font-semibold text-white">Құпиясөз ауысты. Басқа құрылғыларда қайта кіру керек болады.</p>}
      <FormError state={state} />
      <Field name="current" label="Қазіргі құпиясөз" type="password" state={state} required />
      <Field name="next" label="Жаңа құпиясөз" type="password" state={state} required hint="Кемінде 10 таңба." />
      <Field name="again" label="Жаңасын қайталаңыз" type="password" state={state} required />
      <Submit>Ауыстыру</Submit>
    </form>
  );
}
