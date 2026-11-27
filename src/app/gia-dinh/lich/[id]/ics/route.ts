import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { buildVisitIcs } from "@/lib/ics";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const { id } = await params;
  const booking = await prisma.booking.findUnique({
    where: { id },
    include: { slot: { include: { facility: true } }, resident: true },
  });
  if (!booking || booking.userId !== user.id) return new Response("Not found", { status: 404 });

  const { facility } = booking.slot;
  const ics = buildVisitIcs({
    uid: `${booking.id}@hen-tham`,
    start: booking.slot.startsAt,
    end: new Date(booking.slot.startsAt.getTime() + facility.slotMinutes * 60_000),
    summary: `Thăm ${booking.resident.fullName} (${booking.visitorCount} khách)`,
    location: `${facility.name}, ${facility.address}`,
    description: `Mã lịch: ${booking.code}. Đưa mã này cho nhân viên khi đến.`,
  });

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="hen-tham-${booking.code}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
