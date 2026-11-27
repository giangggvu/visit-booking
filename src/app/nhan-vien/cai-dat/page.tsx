import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { getFacility } from "@/lib/booking/service";
import { minutesToHHmm, WEEKDAY_NAMES } from "@/lib/time";
import { Card, PageHeader } from "@/components/ui";
import { OpeningHoursForm, RulesForm } from "./settings-forms";

export const metadata: Metadata = { title: "Giờ thăm và luật đặt lịch" };

export default async function SettingsPage() {
  await requireUser("STAFF");
  const facility = await getFacility(prisma);

  const hours = Object.fromEntries(
    WEEKDAY_NAMES.map((_, weekday) => [
      `day${weekday}`,
      facility.openingHours
        .filter((h) => h.weekday === weekday)
        .sort((a, b) => a.startMinute - b.startMinute)
        .map((h) => `${minutesToHHmm(h.startMinute)}-${minutesToHHmm(h.endMinute)}`)
        .join(", "),
    ]),
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Giờ thăm và luật đặt lịch">{facility.name}</PageHeader>

      <Card aria-labelledby="gio-tham">
        <h2 id="gio-tham" className="mb-1 text-2xl font-bold">
          Giờ thăm theo thứ
        </h2>
        <p className="mb-5 text-lg text-muted">
          Viết theo dạng <span className="font-mono">09:00-11:00, 14:30-17:00</span>. Để trống nếu ngày đó không nhận
          khách.
        </p>
        <OpeningHoursForm initial={hours} />
      </Card>

      <Card aria-labelledby="luat">
        <h2 id="luat" className="mb-5 text-2xl font-bold">
          Luật đặt lịch
        </h2>
        <RulesForm
          initial={{
            slotMinutes: String(facility.slotMinutes),
            slotCapacity: String(facility.slotCapacity),
            maxVisitorsPerBooking: String(facility.maxVisitorsPerBooking),
            bookingWindowDays: String(facility.bookingWindowDays),
            cancelCutoffHours: String(facility.cancelCutoffMinutes / 60),
          }}
        />
      </Card>
    </div>
  );
}
