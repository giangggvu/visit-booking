import type { Db } from "@/lib/db";
import { BookingError } from "@/lib/booking/errors";

/** Collapse whitespace and use NFC so "Nguyễn  Văn A" typed on any keyboard matches. */
export function normalizeName(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/g, " ");
}

/**
 * A family member asks to be linked to a resident by full name and room.
 * They never see a list of residents: that list is private.
 */
export async function requestLink(
  db: Db,
  input: { userId: string; residentName: string; room: string; relationship: string },
) {
  const resident = await db.resident.findFirst({
    where: {
      active: true,
      fullName: { equals: normalizeName(input.residentName), mode: "insensitive" },
      room: { equals: input.room.trim(), mode: "insensitive" },
    },
  });
  if (!resident) throw new BookingError("RESIDENT_NOT_FOUND");

  const existing = await db.familyLink.findUnique({
    where: { userId_residentId: { userId: input.userId, residentId: resident.id } },
  });
  if (existing?.status === "APPROVED") throw new BookingError("LINK_ALREADY_APPROVED");
  if (existing?.status === "PENDING") throw new BookingError("LINK_PENDING");

  // A rejected request can be sent again; it goes back to PENDING.
  return db.familyLink.upsert({
    where: { userId_residentId: { userId: input.userId, residentId: resident.id } },
    create: { userId: input.userId, residentId: resident.id, relationship: input.relationship.trim() },
    update: { status: "PENDING", relationship: input.relationship.trim(), reviewedAt: null, reviewedById: null },
  });
}

export async function reviewLink(
  db: Db,
  input: { linkId: string; staffId: string; approve: boolean },
  now: Date = new Date(),
) {
  const { count } = await db.familyLink.updateMany({
    where: { id: input.linkId, status: "PENDING" },
    data: { status: input.approve ? "APPROVED" : "REJECTED", reviewedById: input.staffId, reviewedAt: now },
  });
  if (count === 0) throw new BookingError("LINK_NOT_FOUND");
}
