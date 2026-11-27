import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { noShowAction, rowCheckInAction } from "@/app/actions/staff";
import { canMarkNoShow } from "@/lib/booking/rules";
import { getDaySlots, getFacility, rulesOf, todayIn } from "@/lib/booking/service";
import { addLocalDays, formatLocalDateLong, formatTime, startOfLocalDay } from "@/lib/time";
import { InlineActionForm } from "@/components/action-form";
import { Alert, Card, PageHeader, StatusBadge } from "@/components/ui";
import { Notice } from "@/components/notice";
import { CheckInPanel } from "./check-in-panel";

export const metadata: Metadata = { title: "Hôm nay" };

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ "thong-bao"?: string }> }) {
  await requireUser("STAFF");
  const notice = (await searchParams)["thong-bao"];
  const facility = await getFacility(prisma);
  const rules = rulesOf(facility);
  const tz = facility.timezone;
  const now = new Date();
  const today = todayIn(facility, now);
  const dayStart = startOfLocalDay(today, tz);
  const dayEnd = startOfLocalDay(addLocalDays(today, 1), tz);

  const [slots, bookings, closures] = await Promise.all([
    getDaySlots(prisma, facility, today, now),
    prisma.booking.findMany({
      where: {
        slot: { facilityId: facility.id, startsAt: { gte: dayStart, lt: dayEnd } },
        status: { not: "CANCELLED" },
      },
      include: { slot: true, resident: true, user: true },
      orderBy: [{ slot: { startsAt: "asc" } }, { createdAt: "asc" }],
    }),
    prisma.closure.findMany({ where: { facilityId: facility.id, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } } }),
  ]);

  const totalVisitors = bookings.reduce((s, b) => s + b.visitorCount, 0);
  const arrived = bookings.filter((b) => b.status === "CHECKED_IN");
  const waiting = bookings.filter((b) => b.status === "BOOKED");

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Hôm nay">{formatLocalDateLong(today, tz)}</PageHeader>
      <Notice message={notice} />

      {closures.map((c) => (
        <Alert key={c.id} tone="warn">
          Đóng cửa {formatTime(c.startsAt, tz)}–{formatTime(c.endsAt, tz)}: {c.reason}
        </Alert>
      ))}

      <Card aria-labelledby="check-in">
        <h2 id="check-in" className="mb-4 text-2xl font-bold">
          Check-in khách
        </h2>
        <CheckInPanel />
      </Card>

      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          ["Lượt đặt", bookings.length],
          ["Tổng khách", totalVisitors],
          ["Đã đến", arrived.length],
          ["Đang chờ", waiting.length],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-line/40 bg-paper p-4">
            <dt className="text-lg text-muted">{label}</dt>
            <dd className="text-4xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="theo-gio">
        <h2 id="theo-gio" className="mb-4 text-2xl font-bold">
          Khách theo giờ
        </h2>
        {slots.length === 0 && <p className="text-lg">Hôm nay viện không nhận khách.</p>}
        <div className="flex flex-col gap-5">
          {slots.map((slot) => {
            const list = bookings.filter((b) => b.slot.startsAt.getTime() === slot.startsAt.getTime());
            const time = formatTime(slot.startsAt, tz);
            return (
              <section
                key={time}
                aria-labelledby={`slot-${time}`}
                className="rounded-2xl border border-line/40 bg-paper"
              >
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line/30 px-5 py-3">
                  <h3 id={`slot-${time}`} className="text-2xl font-bold">
                    {time}
                  </h3>
                  <p className="text-lg">
                    {slot.closed ? "Đóng cửa" : `${slot.bookedCount}/${rules.slotCapacity} khách`}
                  </p>
                </header>
                {list.length === 0 ? (
                  <p className="px-5 py-3 text-lg text-muted">Chưa có khách.</p>
                ) : (
                  <ul className="divide-y divide-line/30">
                    {list.map((b) => (
                      <li
                        key={b.id}
                        className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center md:justify-between"
                      >
                        <div className="text-lg">
                          <p>
                            <strong>{b.user.fullName}</strong> · {b.visitorCount} khách
                            {b.user.phone && <span className="text-muted"> · {b.user.phone}</span>}
                          </p>
                          <p>
                            Thăm {b.resident.fullName}, phòng {b.resident.room} · mã{" "}
                            <span className="font-mono font-bold tracking-widest">{b.code}</span>
                          </p>
                          <p className="mt-1">
                            <StatusBadge status={b.status} />
                          </p>
                        </div>
                        {b.status === "BOOKED" && (
                          <div className="flex flex-wrap gap-2">
                            <InlineActionForm
                              action={rowCheckInAction}
                              fields={{ code: b.code }}
                              label={`Check-in ${b.code}`}
                              variant="primary"
                            />
                            {canMarkNoShow(rules, now, slot.startsAt) && (
                              <InlineActionForm action={noShowAction} fields={{ bookingId: b.id }} label="Không đến" />
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </section>
    </div>
  );
}
