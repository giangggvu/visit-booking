import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { deleteClosureAction } from "@/app/actions/staff";
import { getFacility, todayIn } from "@/lib/booking/service";
import { formatLongDate, formatTime, minutesOfDay } from "@/lib/time";
import { InlineActionForm } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";
import { Notice } from "@/components/notice";
import { ClosureForm } from "./closure-form";

export const metadata: Metadata = { title: "Ngày đóng cửa" };

export default async function ClosuresPage({ searchParams }: { searchParams: Promise<{ "thong-bao"?: string }> }) {
  await requireUser("STAFF");
  const notice = (await searchParams)["thong-bao"];
  const facility = await getFacility(prisma);
  const tz = facility.timezone;
  const closures = await prisma.closure.findMany({
    where: { facilityId: facility.id, endsAt: { gt: new Date() } },
    orderBy: { startsAt: "asc" },
  });

  const describe = (startsAt: Date, endsAt: Date) => {
    const lastMoment = new Date(endsAt.getTime() - 1);
    const wholeDays = minutesOfDay(startsAt, tz) === 0 && minutesOfDay(endsAt, tz) === 0;
    if (wholeDays) {
      const from = formatLongDate(startsAt, tz);
      const to = formatLongDate(lastMoment, tz);
      return from === to ? `Cả ngày ${from}` : `Từ ${from} đến hết ${to}`;
    }
    return `${formatLongDate(startsAt, tz)} ${formatTime(startsAt, tz)} → ${formatLongDate(endsAt, tz)} ${formatTime(endsAt, tz)}`;
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Ngày đóng cửa">
        Ngày lễ, dịch bệnh hoặc việc riêng của viện. Khi thêm, các lịch đã đặt trong thời gian đó sẽ tự huỷ và trả lại
        chỗ.
      </PageHeader>
      <Notice message={notice} />

      <section aria-labelledby="sap-toi">
        <h2 id="sap-toi" className="mb-4 text-2xl font-bold">
          Sắp tới
        </h2>
        {closures.length === 0 ? (
          <p className="text-lg text-muted">Không có ngày đóng cửa nào sắp tới.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {closures.map((c) => (
              <li key={c.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-lg">
                    <p className="text-xl font-bold">{c.reason}</p>
                    <p>{describe(c.startsAt, c.endsAt)}</p>
                  </div>
                  <InlineActionForm
                    action={deleteClosureAction}
                    fields={{ closureId: c.id }}
                    label={`Xoá: ${c.reason}`}
                    variant="danger"
                  />
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Card aria-labelledby="them-ngay">
        <h2 id="them-ngay" className="mb-4 text-2xl font-bold">
          Thêm ngày đóng cửa
        </h2>
        <ClosureForm today={todayIn(facility)} />
      </Card>
    </div>
  );
}
