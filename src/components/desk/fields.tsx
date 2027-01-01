"use client";

import { type ReactNode, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/app/(desk)/redaksia/actions";
import { asset } from "@/lib/demo";

type FieldProps = {
  name: string;
  label: string;
  state: FormState;
  initial?: string | null;
  hint?: string;
  required?: boolean;
  type?: string;
  rows?: number;
  options?: { value: string; label: string }[];
  className?: string;
};

export function Field({ name, label, state, initial, hint, required, type = "text", rows, options, className = "" }: FieldProps) {
  const error = state?.errors?.[name];
  const describedBy = [error && `${name}-error`, hint && `${name}-hint`].filter(Boolean).join(" ") || undefined;
  const common = {
    id: name,
    name,
    required,
    defaultValue: state?.values?.[name] ?? initial ?? "",
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    className: `field ${error ? "border-al!" : ""}`,
  };
  return (
    <div className={className}>
      <label htmlFor={name} className="mb-1 block font-semibold">
        {label}
        {required && <span className="text-al"> *</span>}
      </label>
      {options ? (
        // key: после сброса формы React не возвращает выбранный пункт, поэтому список создаётся заново
        <select key={common.defaultValue} {...common}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      ) : rows ? (
        <textarea {...common} rows={rows} />
      ) : (
        <input {...common} type={type} />
      )}
      {error && <p id={`${name}-error`} className="mt-1 font-semibold text-al">{error}</p>}
      {hint && <p id={`${name}-hint`} className="mt-1 text-[0.9375rem] text-soft">{hint}</p>}
    </div>
  );
}

export function Check({ name, label, state, initial }: { name: string; label: string; state: FormState; initial?: boolean }) {
  const checked = state?.values ? state.values[name] === "on" : initial;
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" name={name} defaultChecked={checked} className="size-5 accent-kok" />
      {label}
    </label>
  );
}

/** Снимок: текущий, новый с предпросмотром и возможность убрать. */
export function ImageField({ name, label, state, initial }: { name: string; label: string; state: FormState; initial?: string | null }) {
  const current = state?.values?.[name] ?? initial ?? "";
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const shown = preview ?? current;
  return (
    <div>
      <label htmlFor={`${name}File`} className="mb-1 block font-semibold">{label}</label>
      <input type="hidden" name={name} value={current} />
      {shown && (
        <img src={asset(shown)} alt="" className="mb-3 max-h-56 rounded-sm bg-aspan object-contain" />
      )}
      <input
        id={`${name}File`}
        name={`${name}File`}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={(event) => {
          const file = event.target.files?.[0];
          setPreview(file ? URL.createObjectURL(file) : null);
        }}
        className="block w-full file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-md file:border-0 file:bg-aspan-deep file:px-4 file:font-semibold"
      />
      <p className="mt-1 text-[0.9375rem] text-soft">JPG, PNG, WebP немесе AVIF, 8 МБ-қа дейін.</p>
      {current && !preview && (
        <label className="mt-1 flex min-h-11 items-center gap-3">
          <input type="checkbox" name={`${name}Remove`} className="size-5 accent-kok" />
          Суретті алып тастау
        </label>
      )}
    </div>
  );
}

export function Submit({ children, className = "button", ...props }: { children: ReactNode; className?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${className} disabled:opacity-60`} {...props}>
      {pending ? "Күте тұрыңыз…" : children}
    </button>
  );
}

export function FormError({ state }: { state: FormState }) {
  if (!state?.errors) return null;
  return (
    <p role="alert" className="rounded-md bg-al px-4 py-3 font-semibold text-white">
      {state.errors.form ?? "Сақталмады. Қызыл жолдарды түзетіңіз."}
    </p>
  );
}
