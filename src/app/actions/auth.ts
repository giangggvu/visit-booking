"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, deleteSession } from "@/lib/auth/session";
import { homeFor } from "@/lib/auth/dal";
import { formValues, type ActionState } from "@/lib/action-state";
import { fieldErrorsOf, loginSchema, registerSchema } from "@/lib/validation";

// Compared against when the email does not exist, so both paths take as long.
const DUMMY_HASH = "$2b$12$qhmBpBb8VjvXlPDpvayAme/4vgU2Wed0YmVVde7/s3VWGj/mqHYf2";

export async function login(_: ActionState, formData: FormData): Promise<ActionState> {
  const values = formValues(formData, ["email"]);
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error), values };

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  const valid = await verifyPassword(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) return { ok: false, message: "Email hoặc mật khẩu không đúng.", values };

  await createSession(user.id);
  redirect(homeFor(user.role));
}

export async function register(_: ActionState, formData: FormData): Promise<ActionState> {
  const values = formValues(formData, ["fullName", "email", "phone"]);
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error), values };

  const { fullName, email, phone, password } = parsed.data;
  if (await prisma.user.findUnique({ where: { email } })) {
    return { ok: false, fieldErrors: { email: ["Email này đã được dùng. Bạn hãy đăng nhập."] }, values };
  }
  // Self-registration always creates a FAMILY account; staff accounts are created by the facility.
  const user = await prisma.user.create({
    data: { fullName, email, phone: phone || null, passwordHash: await hashPassword(password), role: "FAMILY" },
  });
  await createSession(user.id);
  redirect("/gia-dinh/nguoi-than?moi=1");
}

export async function logout(): Promise<void> {
  await deleteSession();
  redirect("/");
}
