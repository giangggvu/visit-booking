import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { homeFor } from "@/lib/auth/dal";
import { prisma } from "@/lib/db";
import { describeWindows } from "@/lib/booking/rules";
import { Card, LinkButton } from "@/components/ui";

export default async function HomePage() {
  const user = await getSessionUser();
  if (user) redirect(homeFor(user.role));

  const facility = await prisma.facility.findFirst({ include: { openingHours: true } });

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-5 pt-4">
        <h1 className="text-4xl font-bold leading-tight sm:text-5xl">Đặt lịch thăm người thân, nhẹ nhàng và rõ ràng</h1>
        <p className="max-w-2xl text-xl text-muted">
          Chọn người thân, chọn giờ còn chỗ, nhận mã để đưa cho nhân viên khi đến. Viện luôn biết trước có bao nhiêu
          khách, để các cụ được nghỉ ngơi và đón khách thoải mái.
        </p>
        <div className="flex flex-wrap gap-3">
          <LinkButton href="/dang-nhap">Đăng nhập</LinkButton>
          <LinkButton href="/dang-ky" variant="secondary">
            Tạo tài khoản người nhà
          </LinkButton>
        </div>
      </section>

      <div className="grid gap-5 sm:grid-cols-3">
        {[
          ["1", "Chọn người thân", "Chỉ những người thân bạn đã được viện xác nhận."],
          ["2", "Chọn ngày và giờ", "Thấy ngay khung giờ nào còn chỗ, khung nào đã đủ."],
          ["3", "Nhận mã lịch", "Đưa mã hoặc mã QR cho nhân viên khi đến nơi."],
        ].map(([n, title, text]) => (
          <Card key={n}>
            <p
              aria-hidden="true"
              className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-brand text-xl font-bold text-white"
            >
              {n}
            </p>
            <h2 className="text-xl font-bold">{title}</h2>
            <p className="mt-1 text-lg text-muted">{text}</p>
          </Card>
        ))}
      </div>

      {facility && (
        <Card>
          <h2 className="text-2xl font-bold">{facility.name}</h2>
          <p className="text-lg text-muted">{facility.address}</p>
          <p className="mt-3 text-lg">
            Giờ thăm hằng ngày: <strong>{describeWindows(facility.openingHours.filter((h) => h.weekday === 1))}</strong>
            . Mỗi khung {facility.slotMinutes} phút, tối đa {facility.slotCapacity} khách.
          </p>
        </Card>
      )}
    </div>
  );
}
