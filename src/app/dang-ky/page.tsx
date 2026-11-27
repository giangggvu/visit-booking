import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { homeFor } from "@/lib/auth/dal";
import { Card, PageHeader } from "@/components/ui";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Tạo tài khoản" };

export default async function RegisterPage() {
  const user = await getSessionUser();
  if (user) redirect(homeFor(user.role));

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="Tạo tài khoản người nhà">
        Sau khi tạo tài khoản, bạn gửi yêu cầu liên kết với người thân. Nhân viên viện duyệt xong là đặt lịch được.
      </PageHeader>
      <Card>
        <RegisterForm />
        <p className="mt-6 text-lg">
          Đã có tài khoản?{" "}
          <Link href="/dang-nhap" className="font-semibold text-brand underline underline-offset-4">
            Đăng nhập
          </Link>
        </p>
      </Card>
    </div>
  );
}
