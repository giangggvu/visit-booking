"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createBookingAction } from "@/app/actions/family";
import { FormMessage, SubmitButton } from "@/components/form";
import { Card } from "@/components/ui";

export function ConfirmBookingForm(props: {
  residentId: string;
  date: string;
  time: string;
  maxVisitors: number;
  cancelHours: number;
  backHref: string;
}) {
  const [state, action] = useActionState(createBookingAction, null);
  const options = Array.from({ length: props.maxVisitors }, (_, i) => i + 1);

  return (
    <Card>
      <form action={action} className="flex flex-col gap-6">
        <input type="hidden" name="residentId" value={props.residentId} />
        <input type="hidden" name="date" value={props.date} />
        <input type="hidden" name="time" value={props.time} />

        <fieldset>
          <legend className="mb-1 text-2xl font-bold">Bao nhiêu người cùng đi thăm?</legend>
          <p className="mb-3 text-lg text-muted">Tính cả bạn. Tối đa {props.maxVisitors} người cho lượt này.</p>
          <div className="flex flex-wrap gap-3">
            {options.map((n) => (
              <label
                key={n}
                className="flex min-h-16 min-w-28 cursor-pointer items-center justify-center gap-3 rounded-xl border-2 border-brand bg-paper px-5 text-xl font-bold has-[:checked]:bg-brand has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-focus"
              >
                <input
                  type="radio"
                  name="visitorCount"
                  value={n}
                  defaultChecked={n === 1}
                  className="h-6 w-6 accent-brand"
                />
                {n} người
              </label>
            ))}
          </div>
        </fieldset>

        <p className="text-lg">
          Bạn có thể huỷ lịch trước giờ thăm ít nhất <strong>{props.cancelHours} giờ</strong>.
        </p>

        <FormMessage state={state} />
        {state && !state.ok && (
          <Link href={props.backHref} className="text-lg font-semibold text-brand underline underline-offset-4">
            Chọn khung giờ khác
          </Link>
        )}

        <SubmitButton pendingText="Đang giữ chỗ…" className="w-full sm:w-auto">
          Xác nhận đặt lịch
        </SubmitButton>
      </form>
    </Card>
  );
}
