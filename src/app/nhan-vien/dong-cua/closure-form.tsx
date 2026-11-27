"use client";

import { useActionState, useState } from "react";
import { createClosureAction } from "@/app/actions/staff";
import { Field, FormMessage, SubmitButton } from "@/components/form";

export function ClosureForm({ today }: { today: string }) {
  const [state, action] = useActionState(createClosureAction, null);
  const [allDay, setAllDay] = useState(true);
  const v = state?.ok ? undefined : state?.values;
  const e = state?.fieldErrors;

  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormMessage state={state} />
      <Field
        label="Lý do"
        name="reason"
        required
        hint="Ví dụ: Tết Nguyên đán, phun khử khuẩn"
        defaultValue={v?.reason}
        errors={e?.reason}
      />
      <label className="flex min-h-12 items-center gap-3 text-lg font-semibold">
        <input
          type="checkbox"
          name="allDay"
          checked={allDay}
          onChange={(ev) => setAllDay(ev.target.checked)}
          className="h-6 w-6 accent-brand"
        />
        Đóng cửa cả ngày
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Từ ngày"
          name="startDate"
          type="date"
          min={today}
          required
          defaultValue={v?.startDate ?? today}
          errors={e?.startDate}
        />
        <Field
          label="Đến ngày"
          name="endDate"
          type="date"
          min={today}
          required
          defaultValue={v?.endDate ?? today}
          errors={e?.endDate}
        />
        {!allDay && (
          <>
            <Field
              label="Từ giờ"
              name="startTime"
              type="time"
              required
              defaultValue={v?.startTime}
              errors={e?.startTime}
            />
            <Field label="Đến giờ" name="endTime" type="time" required defaultValue={v?.endTime} errors={e?.endTime} />
          </>
        )}
      </div>
      <SubmitButton pendingText="Đang lưu…">Thêm ngày đóng cửa</SubmitButton>
    </form>
  );
}
