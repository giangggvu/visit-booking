"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/action-state";
import { Alert, buttonClass } from "./ui";

export function SubmitButton({
  children,
  pendingText = "Đang xử lý…",
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { pendingText?: string; variant?: "primary" | "secondary" | "danger" }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className={buttonClass(variant, className)}
      {...props}
    >
      {pending ? pendingText : children}
    </button>
  );
}

export function Field({
  label,
  name,
  hint,
  errors,
  className = "",
  ...props
}: ComponentProps<"input"> & { label: string; name: string; hint?: ReactNode; errors?: string[] }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, errors?.length ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-lg font-semibold">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="text-base text-muted">
          {hint}
        </p>
      )}
      <input
        id={id}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={describedBy}
        className="min-h-14 rounded-xl border-2 border-line bg-paper px-4 text-lg aria-[invalid=true]:border-danger"
        {...props}
      />
      {errors?.length ? (
        <p id={errorId} className="text-base font-semibold text-danger">
          {errors.join(" ")}
        </p>
      ) : null}
    </div>
  );
}

/** Announces the result of a form action to screen readers and sighted users. */
export function FormMessage({ state }: { state: ActionState }) {
  return (
    <div aria-live="polite" aria-atomic="true">
      {state?.message && (
        <Alert tone={state.ok ? "success" : "danger"} role={state.ok ? "status" : "alert"}>
          {state.message}
        </Alert>
      )}
    </div>
  );
}
