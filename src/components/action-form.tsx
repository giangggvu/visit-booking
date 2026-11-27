"use client";

import { useActionState, useState } from "react";
import type { ActionState } from "@/lib/action-state";
import { FormMessage, SubmitButton } from "./form";
import { Button } from "./ui";

type Action = (state: ActionState, formData: FormData) => Promise<ActionState>;

/** A one-button form (approve, mark no-show, …) that shows its own result. */
export function InlineActionForm({
  action,
  fields,
  label,
  variant = "secondary",
  pendingText,
  className = "",
}: {
  action: Action;
  fields: Record<string, string>;
  label: string;
  variant?: "primary" | "secondary" | "danger";
  pendingText?: string;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className={`flex flex-col gap-2 ${className}`}>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <SubmitButton variant={variant} pendingText={pendingText}>
        {label}
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

/** Destructive actions ask once more, in the page rather than in a browser dialog. */
export function ConfirmActionForm({
  action,
  fields,
  label,
  question,
  confirmLabel,
}: {
  action: Action;
  fields: Record<string, string>;
  label: string;
  question: string;
  confirmLabel: string;
}) {
  const [state, formAction] = useActionState(action, null);
  const [asking, setAsking] = useState(false);

  if (state?.ok) return <FormMessage state={state} />;

  return (
    <div className="flex flex-col gap-3">
      {!asking ? (
        <Button type="button" variant="danger" onClick={() => setAsking(true)}>
          {label}
        </Button>
      ) : (
        <form action={formAction} className="flex flex-col gap-3 rounded-xl border-2 border-danger p-4">
          <p className="text-lg font-semibold" id="confirm-question">
            {question}
          </p>
          {Object.entries(fields).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <div className="flex flex-wrap gap-3">
            <SubmitButton variant="danger" aria-describedby="confirm-question">
              {confirmLabel}
            </SubmitButton>
            <Button type="button" variant="secondary" onClick={() => setAsking(false)}>
              Không, giữ lại
            </Button>
          </div>
        </form>
      )}
      <FormMessage state={state} />
    </div>
  );
}
