"use client";

import { useActionState, useEffect, useRef } from "react";
import { addResidentAction } from "@/app/actions/staff";
import { Field, FormMessage, SubmitButton } from "@/components/form";

export function ResidentForm() {
  const [state, action] = useActionState(addResidentAction, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  const v = state?.ok ? undefined : state?.values;
  return (
    <form ref={ref} action={action} className="grid gap-5 sm:grid-cols-[2fr_1fr_auto] sm:items-end" noValidate>
      <Field label="Họ tên" name="fullName" required defaultValue={v?.fullName} errors={state?.fieldErrors?.fullName} />
      <Field label="Phòng" name="room" required defaultValue={v?.room} errors={state?.fieldErrors?.room} />
      <SubmitButton>Thêm</SubmitButton>
      <div className="sm:col-span-3">
        <FormMessage state={state} />
      </div>
    </form>
  );
}
