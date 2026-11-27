"use client";

import { useActionState } from "react";
import { updateOpeningHoursAction, updateRulesAction } from "@/app/actions/staff";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { WEEKDAY_NAMES } from "@/lib/time";

// Monday first, as on a Vietnamese wall calendar.
const ORDER = [1, 2, 3, 4, 5, 6, 0];

export function OpeningHoursForm({ initial }: { initial: Record<string, string> }) {
  const [state, action] = useActionState(updateOpeningHoursAction, null);
  const values = state?.values ?? initial;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      {ORDER.map((weekday) => (
        <Field
          key={weekday}
          label={WEEKDAY_NAMES[weekday]}
          name={`day${weekday}`}
          defaultValue={values[`day${weekday}`]}
          errors={state?.fieldErrors?.[`day${weekday}`]}
          className="sm:grid sm:grid-cols-[10rem_1fr] sm:items-center sm:gap-x-4"
        />
      ))}
      <SubmitButton pendingText="Đang lưu…">Lưu giờ thăm</SubmitButton>
    </form>
  );
}

export function RulesForm({ initial }: { initial: Record<string, string> }) {
  const [state, action] = useActionState(updateRulesAction, null);
  const v = state?.values ?? initial;
  const e = state?.fieldErrors;
  return (
    <form action={action} className="grid gap-5 sm:grid-cols-2" noValidate>
      <div className="sm:col-span-2">
        <FormMessage state={state} />
      </div>
      <Field
        label="Độ dài mỗi khung (phút)"
        name="slotMinutes"
        type="number"
        inputMode="numeric"
        min={10}
        defaultValue={v.slotMinutes}
        errors={e?.slotMinutes}
      />
      <Field
        label="Sức chứa mỗi khung (khách)"
        name="slotCapacity"
        type="number"
        inputMode="numeric"
        min={1}
        defaultValue={v.slotCapacity}
        errors={e?.slotCapacity}
      />
      <Field
        label="Tối đa khách mỗi lượt đặt"
        name="maxVisitorsPerBooking"
        type="number"
        inputMode="numeric"
        min={1}
        defaultValue={v.maxVisitorsPerBooking}
        errors={e?.maxVisitorsPerBooking}
      />
      <Field
        label="Đặt trước tối đa (ngày)"
        name="bookingWindowDays"
        type="number"
        inputMode="numeric"
        min={1}
        defaultValue={v.bookingWindowDays}
        errors={e?.bookingWindowDays}
      />
      <Field
        label="Huỷ trước ít nhất (giờ)"
        name="cancelCutoffHours"
        type="number"
        inputMode="decimal"
        min={0}
        step={0.5}
        defaultValue={v.cancelCutoffHours}
        errors={e?.cancelCutoffHours}
      />
      <div className="sm:col-span-2">
        <SubmitButton pendingText="Đang lưu…">Lưu luật đặt lịch</SubmitButton>
      </div>
    </form>
  );
}
