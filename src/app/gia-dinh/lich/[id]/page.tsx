import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { cancelBookingAction } from "@/app/actions/family";
import { canCancel, cancelDeadline } from "@/lib/booking/rules";
import { rulesOf } from "@/lib/booking/service";
import { formatLongDate, formatTime } from "@/lib/time";
import { ConfirmActionForm } from "@/components/action-form";
import { Notice } from "@/components/notice";
import { Alert, Card, LinkButton, PageHeader, StatusBadge, buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Chi tiết lịch thăm" };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ moi?: string; "thong-bao"?: string }>;

export default async function BookingDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const user = await requireUser("FAMILY");
  const { id } = await params;
  const { moi, "thong-bao": notice } = await searchParams;

  const booking = await prisma.booking.findUnique({
    where: { id },
    include: { slot: { include: { facility: true } }, resident: true },
  });
  // Someone else's booking looks exactly like a missing one.
  if (!booking || booking.userId !== user.id) notFound();

  const facility = booking.slot.facility;
  const rules = rulesOf(facility);
  const tz = facility.timezone;
  const start = booking.slot.startsAt;
  const active = booking.status === "BOOKED";
  const qrSvg = await QRCode.toString(booking.code, { type: "svg", margin: 1, errorCorrectionLevel: "M" });

  return (
    <div className="flex flex-col gap-6">
      <Notice message={notice} />
      {moi && active && (
        <Alert tone="success" role="status">
          <p className="text-xl font-bold">Đặt lịch thành công!</p>
          <p>Khi đến viện, bạn đưa mã QR hoặc đọc mã lịch bên dưới cho nhân viên.</p>
        </Alert>
      )}

      <PageHeader title="Lịch thăm">
        <StatusBadge status={booking.status} />
      </PageHeader>

      <div className="grid gap-6 md:grid-cols-[1fr_auto]">
        <Card>
          <dl className="grid gap-x-6 gap-y-3 text-lg sm:grid-cols-[max-content_1fr]">
            <dt className="text-muted">Ngày</dt>
            <dd className="text-xl font-bold">{formatLongDate(start, tz)}</dd>
            <dt className="text-muted">Giờ</dt>
            <dd className="text-xl font-bold">
              {formatTime(start, tz)} – {formatTime(new Date(start.getTime() + rules.slotMinutes * 60_000), tz)}
            </dd>
            <dt className="text-muted">Người thân</dt>
            <dd className="font-semibold">
              {booking.resident.fullName} · phòng {booking.resident.room}
            </dd>
            <dt className="text-muted">Số khách</dt>
            <dd className="font-semibold">{booking.visitorCount} người</dd>
            <dt className="text-muted">Địa chỉ</dt>
            <dd>
              {facility.name}, {facility.address}
            </dd>
            {booking.cancelReason && booking.status === "CANCELLED" && (
              <>
                <dt className="text-muted">Lý do huỷ</dt>
                <dd>{booking.cancelReason}</dd>
              </>
            )}
          </dl>
        </Card>

        <Card className="flex flex-col items-center gap-3 text-center">
          <div
            role="img"
            aria-label={`Mã QR của lịch thăm, mã ${booking.code.split("").join(" ")}`}
            className="h-56 w-56 [&_svg]:h-full [&_svg]:w-full"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <p className="text-lg text-muted">Mã lịch</p>
          <p className="font-mono text-4xl font-bold tracking-[0.3em]">{booking.code}</p>
        </Card>
      </div>

      {active && (
        <div className="flex flex-col gap-4">
          <a
            href={`/gia-dinh/lich/${booking.id}/ics`}
            className={buttonClass("secondary", "w-full sm:w-auto")}
            download
          >
            Thêm vào lịch điện thoại (.ics)
          </a>
          {canCancel(rules, new Date(), start) ? (
            <div>
              <p className="mb-3 text-lg text-muted">
                Bạn có thể huỷ đến {formatTime(cancelDeadline(rules, start), tz)},{" "}
                {formatLongDate(cancelDeadline(rules, start), tz).toLowerCase()}.
              </p>
              <ConfirmActionForm
                action={cancelBookingAction}
                fields={{ bookingId: booking.id }}
                label="Huỷ lịch thăm này"
                question={`Huỷ lịch thăm ${booking.resident.fullName} lúc ${formatTime(start, tz)}?`}
                confirmLabel="Có, huỷ lịch"
              />
            </div>
          ) : (
            <Alert tone="neutral">
              Đã quá hạn huỷ ({rules.cancelCutoffMinutes / 60} giờ trước giờ thăm). Nếu không đến được, xin gọi cho
              viện.
            </Alert>
          )}
        </div>
      )}

      <div>
        <LinkButton href="/gia-dinh" variant="ghost">
          ← Về Lịch của tôi
        </LinkButton>
      </div>
    </div>
  );
}
