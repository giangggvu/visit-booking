import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { getFacility, getSlotsForDates, rulesOf, todayIn, type SlotView } from "@/lib/booking/service";
import { addLocalDays, formatLocalDateShort, formatTime, isLocalDate, weekdayOf } from "@/lib/time";
import { LinkButton, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Lịch tuần" };

function mondayOf(date: string) {
  return addLocalDays(date, -((weekdayOf(date) + 6) % 7));
}

function cell(slot: SlotView | undefined, capacity: number) {
  if (!slot) return { text: "—", sr: "Không nhận khách", cls: "text-muted" };
  if (slot.closed) return { text: "Đóng", sr: "Đóng cửa", cls: "bg-warn-soft text-warn font-semibold" };
  if (slot.remaining === 0)
    return { text: "Đủ", sr: `Đã đủ ${capacity} khách`, cls: "bg-danger-soft text-danger font-bold" };
  const cls = slot.bookedCount === 0 ? "" : "bg-brand-soft text-brand-dark font-semibold";
  return { text: `${slot.remaining}`, sr: `còn ${slot.remaining} chỗ`, cls };
}

export default async function WeekPage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  await requireUser("STAFF");
  const facility = await getFacility(prisma);
  const rules = rulesOf(facility);
  const tz = facility.timezone;
  const { start } = await searchParams;
  const today = todayIn(facility);
  const monday = mondayOf(start && isLocalDate(start) ? start : today);
  const days = Array.from({ length: 7 }, (_, i) => addLocalDays(monday, i));
  const availability = await getSlotsForDates(prisma, facility, days);

  const times = [
    ...new Set(days.flatMap((d) => (availability.get(d) ?? []).map((s) => formatTime(s.startsAt, tz)))),
  ].sort();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Lịch tuần">
        Số chỗ còn lại trong từng khung giờ (sức chứa {rules.slotCapacity} khách mỗi khung).
      </PageHeader>

      <nav aria-label="Chọn tuần" className="flex flex-wrap gap-3">
        <LinkButton href={`/nhan-vien/lich-tuan?start=${addLocalDays(monday, -7)}`} variant="secondary">
          ← Tuần trước
        </LinkButton>
        <LinkButton href="/nhan-vien/lich-tuan" variant="secondary">
          Tuần này
        </LinkButton>
        <LinkButton href={`/nhan-vien/lich-tuan?start=${addLocalDays(monday, 7)}`} variant="secondary">
          Tuần sau →
        </LinkButton>
      </nav>

      <div
        className="overflow-x-auto rounded-2xl border border-line/40 bg-paper"
        tabIndex={0}
        role="region"
        aria-label="Bảng lịch tuần, cuộn ngang được"
      >
        <table className="w-full min-w-[640px] border-collapse text-center text-lg">
          <caption className="sr-only">
            Số chỗ còn lại từ {formatLocalDateShort(days[0])} đến {formatLocalDateShort(days[6])}
          </caption>
          <thead>
            <tr className="border-b-2 border-line/50">
              <th scope="col" className="px-3 py-3 text-left">
                Giờ
              </th>
              {days.map((d) => (
                <th key={d} scope="col" className={`px-2 py-3 ${d === today ? "bg-brand text-white" : ""}`}>
                  {formatLocalDateShort(d)}
                  {d === today && <span className="sr-only"> (hôm nay)</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {times.map((time) => (
              <tr key={time} className="border-b border-line/20">
                <th scope="row" className="px-3 py-2 text-left font-bold">
                  {time}
                </th>
                {days.map((d) => {
                  const slot = availability.get(d)?.find((s) => formatTime(s.startsAt, tz) === time);
                  const c = cell(slot, rules.slotCapacity);
                  return (
                    <td key={d} className={`px-2 py-2 ${c.cls}`}>
                      <span aria-hidden="true">{c.text}</span>
                      <span className="sr-only">{c.sr}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-lg text-muted">Số trong ô là số chỗ còn trống. “Đủ” là đã kín chỗ, “Đóng” là viện đóng cửa.</p>
    </div>
  );
}
