import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { homeFor } from "@/lib/auth/dal";
import { Card, PageHeader } from "@/components/ui";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Đăng nhập" };

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect(homeFor(user.role));

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="Đăng nhập" />
      <Card>
        <LoginForm />
        <p className="mt-6 text-lg">
          Chưa có tài khoản?{" "}
          <Link href="/dang-ky" className="font-semibold text-brand underline underline-offset-4">
            Tạo tài khoản người nhà
          </Link>
        </p>
      </Card>
    </div>
  );
}
