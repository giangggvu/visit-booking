import { isBookingError } from "@/lib/booking/errors";
import type { FieldErrors } from "@/lib/validation";

/** What every form action returns to `useActionState`. */
export type ActionState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: FieldErrors;
  /** Echo of submitted text values so the form keeps them after an error. */
  values?: Record<string, string>;
} | null;

export function formValues(formData: FormData, keys: string[]): Record<string, string> {
  return Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "")]));
}

/** Turns a domain error into a friendly message; rethrows anything unexpected. */
export function errorState(error: unknown, values?: Record<string, string>): ActionState {
  if (isBookingError(error)) return { ok: false, message: error.message, values };
  throw error;
}
