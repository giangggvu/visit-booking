import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { bookableDates } from "@/lib/booking/rules";
import { getFacility, getSlotsForDates, isBookable, rulesOf, type SlotView } from "@/lib/booking/service";
import { formatLocalDateLong, formatLocalDateShort, formatTime, hhmmToMinutes, isLocalDate } from "@/lib/time";
import { Alert, Card, LinkButton, PageHeader, Steps } from "@/components/ui";
import { ConfirmBookingForm } from "./confirm-form";

export const metadata: Metadata = { title: "Đặt lịch thăm" };

const STEP_LABELS = ["Chọn người thân", "Chọn ngày và giờ", "Xác nhận"];

type SearchParams = Promise<{ resident?: string; date?: string; time?: string }>;

function href(params: Record<string, string | undefined>) {
  const q = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])));
  return `/gia-dinh/dat-lich?${q.toString()}`;
}

function slotStatus(slot: SlotView): string {
  if (slot.past) return "Đã qua";
  if (slot.closed) return "Viện đóng cửa";
  if (slot.remaining === 0) return "Đã đủ người";
  return `Còn ${slot.remaining} chỗ`;
}

export default async function BookPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser("FAMILY");
  const params = await searchParams;
  const facility = await getFacility(prisma);
  const rules = rulesOf(facility);
  const tz = facility.timezone;

  const links = await prisma.familyLink.findMany({
    where: { userId: user.id, status: "APPROVED", resident: { active: true } },
    include: { resident: true },
    orderBy: { resident: { fullName: "asc" } },
  });

  if (links.length === 0) {
    return (
      <div>
        <PageHeader title="Đặt lịch thăm" />
        <Alert tone="warn">
          Bạn cần được duyệt liên kết với người thân trước khi đặt lịch.{" "}
          <Link href="/gia-dinh/nguoi-than" className="font-semibold underline underline-offset-4">
            Gửi yêu cầu liên kết
          </Link>
        </Alert>
      </div>
    );
  }

  // Step 1 — with only one resident there is nothing to choose, so skip ahead.
  const resident =
    links.find((l) => l.residentId === params.resident)?.resident ??
    (links.length === 1 ? links[0].resident : undefined);

  if (!resident) {
    return (
      <div>
        <PageHeader title="Đặt lịch thăm" />
        <Steps current={1} labels={STEP_LABELS} />
        <h2 className="mb-4 text-2xl font-bold">Bạn muốn thăm ai?</h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {links.map((l) => (
            <li key={l.id}>
              <Link
                href={href({ resident: l.residentId })}
                className="flex min-h-24 flex-col justify-center rounded-2xl border-2 border-brand bg-paper px-6 py-4 hover:bg-brand-soft"
              >
                <span className="text-2xl font-bold">{l.resident.fullName}</span>
                <span className="text-lg text-muted">
                  Phòng {l.resident.room} · bạn là {l.relationship.toLowerCase()}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  // Step 2 — date and slot.
  const dates = bookableDates(rules, new Date());
  const availability = await getSlotsForDates(prisma, facility, dates);
  const firstOpen = dates.find((d) => availability.get(d)?.some(isBookable)) ?? dates[0];
  const date = params.date && isLocalDate(params.date) && dates.includes(params.date) ? params.date : firstOpen;
  const daySlots = availability.get(date) ?? [];

  const minutes = params.time ? hhmmToMinutes(params.time) : null;
  const chosen = minutes === null ? undefined : daySlots.find((s) => formatTime(s.startsAt, tz) === params.time);
  const residentParam = links.length > 1 ? resident.id : undefined;

  if (!chosen || !isBookable(chosen)) {
    return (
      <div>
        <PageHeader title="Đặt lịch thăm">
          Thăm <strong className="text-ink">{resident.fullName}</strong> (phòng {resident.room}).{" "}
          {links.length > 1 && (
            <Link href="/gia-dinh/dat-lich" className="font-semibold text-brand underline underline-offset-4">
              Đổi người thân
            </Link>
          )}
        </PageHeader>
        <Steps current={2} labels={STEP_LABELS} />

        {params.time && (
          <div className="mb-6">
            <Alert tone="danger" role="alert">
              Khung giờ bạn chọn không còn đặt được. Vui lòng chọn khung khác.
            </Alert>
          </div>
        )}

        <section aria-labelledby="chon-ngay" className="mb-8">
          <h2 id="chon-ngay" className="mb-3 text-2xl font-bold">
            Chọn ngày
          </h2>
          <ul className="flex flex-wrap gap-2">
            {dates.map((d) => {
              const slots = availability.get(d) ?? [];
              const open = slots.some(isBookable);
              const closedAll = slots.length > 0 && slots.every((s) => s.closed);
              const note = slots.length === 0 ? "Nghỉ" : closedAll ? "Đóng cửa" : open ? "Còn chỗ" : "Hết chỗ";
              const selected = d === date;
              return (
                <li key={d}>
                  <Link
                    href={href({ resident: residentParam, date: d })}
                    aria-current={selected ? "date" : undefined}
                    className={`flex min-h-16 w-28 flex-col items-center justify-center rounded-xl border-2 px-2 py-1 text-center ${
                      selected
                        ? "border-brand bg-brand text-white"
                        : open
                          ? "border-brand bg-paper text-ink hover:bg-brand-soft"
                          : "border-line/50 bg-canvas text-muted"
                    }`}
                  >
                    <span className="text-lg font-bold">{formatLocalDateShort(d)}</span>
                    <span className="text-sm font-semibold">{note}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="chon-gio">
          <h2 id="chon-gio" className="mb-1 text-2xl font-bold">
            Chọn giờ · {formatLocalDateLong(date, tz)}
          </h2>
          <p className="mb-4 text-lg text-muted">
            Mỗi khung {rules.slotMinutes} phút, tối đa {rules.slotCapacity} khách.
          </p>
          {daySlots.length === 0 ? (
            <p className="text-lg">Ngày này viện không nhận khách.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {daySlots.map((s) => {
                const time = formatTime(s.startsAt, tz);
                const label = slotStatus(s);
                return (
                  <li key={time}>
                    {isBookable(s) ? (
                      <Link
                        href={href({ resident: residentParam, date, time })}
                        className="flex min-h-20 flex-col items-center justify-center rounded-xl border-2 border-brand bg-paper hover:bg-brand-soft"
                      >
                        <span className="text-2xl font-bold">{time}</span>
                        <span className="text-base font-semibold text-brand-dark">{label}</span>
                      </Link>
                    ) : (
                      <div className="flex min-h-20 flex-col items-center justify-center rounded-xl border-2 border-dashed border-line/60 bg-canvas text-muted">
                        <span className="text-2xl font-bold line-through decoration-2">{time}</span>
                        <span className="text-base font-semibold">{label}</span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    );
  }

  // Step 3 — number of visitors and confirm.
  const maxVisitors = Math.min(rules.maxVisitorsPerBooking, chosen.remaining);
  return (
    <div>
      <PageHeader title="Đặt lịch thăm" />
      <Steps current={3} labels={STEP_LABELS} />
      <Card className="mb-6">
        <h2 className="mb-3 text-2xl font-bold">Kiểm tra lại thông tin</h2>
        <dl className="grid gap-x-6 gap-y-2 text-lg sm:grid-cols-[max-content_1fr]">
          <dt className="text-muted">Người thân</dt>
          <dd className="font-semibold">
            {resident.fullName} · phòng {resident.room}
          </dd>
          <dt className="text-muted">Ngày</dt>
          <dd className="font-semibold">{formatLocalDateLong(date, tz)}</dd>
          <dt className="text-muted">Giờ</dt>
          <dd className="font-semibold">
            {formatTime(chosen.startsAt, tz)} (còn {chosen.remaining} chỗ)
          </dd>
        </dl>
        <p className="mt-4">
          <Link
            href={href({ resident: residentParam, date })}
            className="text-lg font-semibold text-brand underline underline-offset-4"
          >
            ← Chọn giờ khác
          </Link>
        </p>
      </Card>
      <ConfirmBookingForm
        residentId={resident.id}
        date={date}
        time={formatTime(chosen.startsAt, tz)}
        maxVisitors={maxVisitors}
        cancelHours={rules.cancelCutoffMinutes / 60}
        backHref={href({ resident: residentParam, date })}
      />
      <p className="mt-6">
        <LinkButton href="/gia-dinh" variant="ghost">
          Thôi, quay về Lịch của tôi
        </LinkButton>
      </p>
    </div>
  );
}
