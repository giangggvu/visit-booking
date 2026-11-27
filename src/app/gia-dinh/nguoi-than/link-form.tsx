"use client";

import { useActionState, useEffect, useRef } from "react";
import { requestLinkAction } from "@/app/actions/family";
import { Field, FormMessage, SubmitButton } from "@/components/form";

export function LinkRequestForm() {
  const [state, action] = useActionState(requestLinkAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  const e = state?.fieldErrors;
  const v = state?.ok ? undefined : state?.values;
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-5" noValidate>
      <FormMessage state={state} />
      <Field
        label="Họ tên người thân"
        name="residentName"
        required
        defaultValue={v?.residentName}
        errors={e?.residentName}
      />
      <Field label="Số phòng" name="room" required hint="Ví dụ: A101" defaultValue={v?.room} errors={e?.room} />
      <Field
        label="Bạn là gì của người thân?"
        name="relationship"
        required
        hint="Ví dụ: con, cháu, em"
        defaultValue={v?.relationship}
        errors={e?.relationship}
      />
      <SubmitButton pendingText="Đang gửi…">Gửi yêu cầu</SubmitButton>
    </form>
  );
}
