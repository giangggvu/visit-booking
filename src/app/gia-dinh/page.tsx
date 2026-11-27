import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { getFacility, todayIn } from "@/lib/booking/service";
import { formatLongDate, formatTime, startOfLocalDay } from "@/lib/time";
import { Alert, Card, LinkButton, PageHeader, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Lịch của tôi" };

export default async function MyBookingsPage() {
  const user = await requireUser("FAMILY");
  const facility = await getFacility(prisma);
  const todayStart = startOfLocalDay(todayIn(facility), facility.timezone);

  const [approvedLinks, upcoming, history] = await Promise.all([
    prisma.familyLink.count({ where: { userId: user.id, status: "APPROVED" } }),
    prisma.booking.findMany({
      where: { userId: user.id, status: { in: ["BOOKED", "CHECKED_IN"] }, slot: { startsAt: { gte: todayStart } } },
      include: { slot: true, resident: true },
      orderBy: { slot: { startsAt: "asc" } },
    }),
    prisma.booking.findMany({
      where: {
        userId: user.id,
        OR: [{ status: { in: ["CANCELLED", "NO_SHOW"] } }, { slot: { startsAt: { lt: todayStart } } }],
      },
      include: { slot: true, resident: true },
      orderBy: { slot: { startsAt: "desc" } },
      take: 10,
    }),
  ]);
  const tz = facility.timezone;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Lịch của tôi">Các lịch thăm bạn đã đặt.</PageHeader>

      {approvedLinks === 0 ? (
        <Alert tone="warn">
          <p className="font-semibold">Bạn chưa được liên kết với người thân nào.</p>
          <p className="mt-1">
            Hãy{" "}
            <Link href="/gia-dinh/nguoi-than" className="font-semibold underline underline-offset-4">
              gửi yêu cầu liên kết
            </Link>
            . Khi nhân viên duyệt xong, bạn sẽ đặt lịch được.
          </p>
        </Alert>
      ) : (
        <div>
          <LinkButton href="/gia-dinh/dat-lich" className="w-full sm:w-auto">
            + Đặt lịch thăm mới
          </LinkButton>
        </div>
      )}

      <section aria-labelledby="sap-toi">
        <h2 id="sap-toi" className="mb-4 text-2xl font-bold">
          Sắp tới
        </h2>
        {upcoming.length === 0 ? (
          <p className="text-lg text-muted">Bạn chưa có lịch thăm nào sắp tới.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {upcoming.map((b) => (
              <li key={b.id}>
                <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xl font-bold">{formatLongDate(b.slot.startsAt, tz)}</p>
                    <p className="text-2xl font-bold text-brand-dark">{formatTime(b.slot.startsAt, tz)}</p>
                    <p className="text-lg">
                      Thăm <strong>{b.resident.fullName}</strong> · {b.visitorCount} khách
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-3 text-lg">
                      <span>
                        Mã lịch: <strong className="font-mono tracking-widest">{b.code}</strong>
                      </span>
                      <StatusBadge status={b.status} />
                    </p>
                  </div>
                  <LinkButton href={`/gia-dinh/lich/${b.id}`} variant="secondary">
                    Xem mã QR
                    <span className="sr-only">
                      {" "}
                      lịch {formatTime(b.slot.startsAt, tz)}, {formatLongDate(b.slot.startsAt, tz)}
                    </span>
                  </LinkButton>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {history.length > 0 && (
        <section aria-labelledby="da-qua">
          <h2 id="da-qua" className="mb-4 text-2xl font-bold">
            Đã qua và đã huỷ
          </h2>
          <ul className="divide-y divide-line/30 rounded-2xl border border-line/40 bg-paper">
            {history.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-lg">
                <Link href={`/gia-dinh/lich/${b.id}`} className="underline underline-offset-4">
                  {formatLongDate(b.slot.startsAt, tz)}, {formatTime(b.slot.startsAt, tz)} · {b.resident.fullName}
                </Link>
                <StatusBadge status={b.status} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
