"use client";

import { useActionState } from "react";
import { signInAction } from "@/app/(desk)/redaksia/actions";
import { Submit } from "./fields";

export function SignInForm() {
  const [state, action] = useActionState(signInAction, null);
  return (
    <form action={action} className="mt-5 space-y-4">
      {state?.errors?.form && (
        <p role="alert" className="font-semibold text-al">{state.errors.form}</p>
      )}
      <div>
        <label htmlFor="email" className="mb-1 block font-semibold">Электрондық пошта</label>
        <input id="email" name="email" type="email" autoComplete="username" required defaultValue={state?.values?.email} className="field" />
      </div>
      <div>
        <label htmlFor="password" className="mb-1 block font-semibold">Құпиясөз</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="field" />
      </div>
      <Submit className="button w-full">Кіру</Submit>
    </form>
  );
}
