"use client";

import { useActionState } from "react";
import { register } from "@/app/actions/auth";
import { Field, FormMessage, SubmitButton } from "@/components/form";

export function RegisterForm() {
  const [state, action] = useActionState(register, null);
  const e = state?.fieldErrors;
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormMessage state={state} />
      <Field
        label="Họ và tên"
        name="fullName"
        autoComplete="name"
        required
        defaultValue={state?.values?.fullName}
        errors={e?.fullName}
      />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state?.values?.email}
        errors={e?.email}
      />
      <Field
        label="Số điện thoại (không bắt buộc)"
        name="phone"
        type="tel"
        autoComplete="tel"
        hint="Để viện gọi cho bạn khi lịch thăm thay đổi."
        defaultValue={state?.values?.phone}
        errors={e?.phone}
      />
      <Field
        label="Mật khẩu"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="Ít nhất 8 ký tự."
        required
        errors={e?.password}
      />
      <Field
        label="Nhập lại mật khẩu"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        errors={e?.confirm}
      />
      <SubmitButton pendingText="Đang tạo tài khoản…">Tạo tài khoản</SubmitButton>
    </form>
  );
}
