/**
 * Booking operations that touch the database.
 *
 * Capacity guarantee: every change to a slot's `bookedCount` happens inside a
 * transaction that first locks the slot row with SELECT … FOR UPDATE. Two
 * requests for the same slot are therefore serialised by Postgres: the second
 * one waits, then sees the count written by the first. No slot can ever end up
 * with more visitors than its capacity, however many requests arrive at once.
 *
 * Functions take the Prisma client and `now` as arguments so tests can use a
 * real database and a fixed clock.
 */
import { randomUUID } from "node:crypto";
import type { Facility, OpeningHours, Prisma } from "@/generated/prisma/client";
import type { Db } from "@/lib/db";
import { toLocalDate, addLocalDays, startOfLocalDay, type LocalDate } from "@/lib/time";
import { generateBookingCode, normalizeBookingCode } from "./code";
import { BookingError } from "./errors";
import {
  assertBookingRequest,
  canCancel,
  canCheckIn,
  canMarkNoShow,
  hasCapacity,
  isClosed,
  remainingCapacity,
  slotEnd,
  slotStartsForDate,
  type FacilityRules,
} from "./rules";

type Tx = Prisma.TransactionClient;

const TX_OPTIONS = { maxWait: 20_000, timeout: 20_000 } as const;

export function rulesOf(facility: Facility): FacilityRules {
  return {
    timezone: facility.timezone,
    slotMinutes: facility.slotMinutes,
    slotCapacity: facility.slotCapacity,
    maxVisitorsPerBooking: facility.maxVisitorsPerBooking,
    bookingWindowDays: facility.bookingWindowDays,
    cancelCutoffMinutes: facility.cancelCutoffMinutes,
  };
}

/** Timestamps are stored as UTC `timestamp(3)`; cast explicitly so raw SQL never depends on the session time zone. */
function utcParam(d: Date): string {
  return d.toISOString();
}

type LockedSlot = { id: string; bookedCount: number };

async function lockSlotById(tx: Tx, slotId: string): Promise<LockedSlot> {
  const rows = await tx.$queryRaw<LockedSlot[]>`
    SELECT "id", "bookedCount" FROM "Slot" WHERE "id" = ${slotId} FOR UPDATE`;
  if (rows.length === 0) throw new BookingError("BOOKING_NOT_FOUND");
  return rows[0];
}

/** Steps 1 and 2: create the slot row if needed, then lock it. */
async function upsertAndLockSlot(tx: Tx, facilityId: string, startsAt: Date): Promise<LockedSlot> {
  await tx.$executeRaw`
    INSERT INTO "Slot" ("id", "facilityId", "startsAt", "bookedCount")
    VALUES (${randomUUID()}, ${facilityId}, (${utcParam(startsAt)}::timestamptz AT TIME ZONE 'UTC'), 0)
    ON CONFLICT ("facilityId", "startsAt") DO NOTHING`;
  const rows = await tx.$queryRaw<LockedSlot[]>`
    SELECT "id", "bookedCount" FROM "Slot"
    WHERE "facilityId" = ${facilityId}
      AND "startsAt" = (${utcParam(startsAt)}::timestamptz AT TIME ZONE 'UTC')
    FOR UPDATE`;
  return rows[0];
}

function isUniqueViolationOn(error: unknown, field: string): boolean {
  if (typeof error !== "object" || error === null) return false;
  const e = error as { code?: string; meta?: { target?: unknown; driverAdapterError?: unknown } };
  if (e.code !== "P2002") return false;
  return JSON.stringify(e.meta ?? {}).includes(field);
}

// ---------------------------------------------------------------------------
// Family: create and cancel
// ---------------------------------------------------------------------------

export type CreateBookingInput = {
  userId: string;
  residentId: string;
  startsAt: Date;
  visitorCount: number;
};

export async function createBooking(db: Db, input: CreateBookingInput, now: Date = new Date()) {
  // A clash on the random booking code is astronomically rare, but retry anyway.
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.$transaction((tx) => createBookingTx(tx, input, now), TX_OPTIONS);
    } catch (error) {
      if (attempt < 3 && isUniqueViolationOn(error, "code")) continue;
      throw error;
    }
  }
}

async function createBookingTx(tx: Tx, input: CreateBookingInput, now: Date) {
  const { userId, residentId, startsAt, visitorCount } = input;

  const link = await tx.familyLink.findUnique({
    where: { userId_residentId: { userId, residentId } },
    include: { resident: { include: { facility: { include: { openingHours: true } } } } },
  });
  if (!link || link.status !== "APPROVED") throw new BookingError("LINK_NOT_APPROVED");
  if (!link.resident.active) throw new BookingError("RESIDENT_INACTIVE");

  const facility = link.resident.facility;
  const rules = rulesOf(facility);
  const closures = await tx.closure.findMany({
    where: { facilityId: facility.id, startsAt: { lt: slotEnd(rules, startsAt) }, endsAt: { gt: startsAt } },
  });
  assertBookingRequest({ rules, hours: facility.openingHours, closures, now, startsAt, visitorCount });

  // 1–2. Create the slot if it does not exist yet, then lock it.
  const slot = await upsertAndLockSlot(tx, facility.id, startsAt);

  // One active booking per resident per slot. Safe to check here: the slot is locked.
  const clash = await tx.booking.findFirst({
    where: { slotId: slot.id, residentId, status: { in: ["BOOKED", "CHECKED_IN"] } },
    select: { id: true },
  });
  if (clash) throw new BookingError("RESIDENT_ALREADY_BOOKED");

  // 3. Capacity check against the locked, up-to-date count.
  if (!hasCapacity(rules, slot.bookedCount, visitorCount)) throw new BookingError("SLOT_FULL");

  // 4. Create the booking and add to the count.
  const booking = await tx.booking.create({
    data: { code: generateBookingCode(), slotId: slot.id, residentId, userId, visitorCount },
  });
  await tx.slot.update({ where: { id: slot.id }, data: { bookedCount: { increment: visitorCount } } });
  return booking;
}

export async function cancelBooking(db: Db, input: { bookingId: string; userId: string }, now: Date = new Date()) {
  return db.$transaction(async (tx) => {
    const found = await tx.booking.findUnique({
      where: { id: input.bookingId },
      select: { userId: true, slotId: true },
    });
    if (!found || found.userId !== input.userId) throw new BookingError("BOOKING_NOT_FOUND");

    // Lock the slot first, then re-read the booking, so a concurrent cancel or
    // check-in cannot slip in between the read and the write.
    await lockSlotById(tx, found.slotId);
    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: input.bookingId },
      include: { slot: { include: { facility: true } } },
    });
    if (booking.status !== "BOOKED") throw new BookingError("NOT_CANCELLABLE");
    const rules = rulesOf(booking.slot.facility);
    if (!canCancel(rules, now, booking.slot.startsAt)) throw new BookingError("CANCEL_TOO_LATE");

    await tx.slot.update({
      where: { id: booking.slotId },
      data: { bookedCount: { decrement: booking.visitorCount } },
    });
    return tx.booking.update({
      where: { id: booking.id },
      data: { status: "CANCELLED", cancelledAt: now, cancelReason: "Người nhà huỷ" },
    });
  }, TX_OPTIONS);
}

// ---------------------------------------------------------------------------
// Staff: check-in, no-show, closures
// ---------------------------------------------------------------------------

export async function checkInByCode(db: Db, rawCode: string, now: Date = new Date()) {
  const code = normalizeBookingCode(rawCode);
  const booking = await db.booking.findUnique({
    where: { code },
    include: { slot: { include: { facility: true } }, resident: true, user: true },
  });
  if (!booking) throw new BookingError("BOOKING_NOT_FOUND");
  if (!canCheckIn(rulesOf(booking.slot.facility), now, booking.slot.startsAt)) {
    throw new BookingError("CHECKIN_WRONG_DAY");
  }
  // Conditional update: only a BOOKED booking can be checked in, even under races.
  const { count } = await db.booking.updateMany({
    where: { id: booking.id, status: "BOOKED" },
    data: { status: "CHECKED_IN", checkedInAt: now },
  });
  if (count === 0) {
    throw new BookingError(
      "CHECKIN_NOT_ALLOWED",
      booking.status === "CHECKED_IN"
        ? "Lịch này đã check-in rồi."
        : booking.status === "CANCELLED"
          ? "Lịch này đã bị huỷ."
          : undefined,
    );
  }
  return { ...booking, status: "CHECKED_IN" as const, checkedInAt: now };
}

export async function markNoShow(db: Db, bookingId: string, now: Date = new Date()) {
  const booking = await db.booking.findUnique({
    where: { id: bookingId },
    include: { slot: { include: { facility: true } } },
  });
  if (!booking) throw new BookingError("BOOKING_NOT_FOUND");
  if (!canMarkNoShow(rulesOf(booking.slot.facility), now, booking.slot.startsAt)) {
    throw new BookingError("NO_SHOW_TOO_EARLY");
  }
  const { count } = await db.booking.updateMany({
    where: { id: bookingId, status: "BOOKED" },
    data: { status: "NO_SHOW" },
  });
  if (count === 0) throw new BookingError("CHECKIN_NOT_ALLOWED", "Chỉ đánh dấu được lịch đang chờ khách.");
}

/**
 * Adds a closure and cancels every active booking it overlaps, releasing the
 * capacity in the same transaction. Returns how many bookings were cancelled.
 */
export async function createClosure(
  db: Db,
  input: { facilityId: string; startsAt: Date; endsAt: Date; reason: string },
  now: Date = new Date(),
) {
  if (input.endsAt.getTime() <= input.startsAt.getTime()) throw new BookingError("INVALID_CLOSURE");

  return db.$transaction(async (tx) => {
    const facility = await tx.facility.findUniqueOrThrow({ where: { id: input.facilityId } });
    const closure = await tx.closure.create({ data: input });

    // Slots overlapping [startsAt, endsAt): start < endsAt and start + slotMinutes > startsAt.
    const earliestStart = new Date(input.startsAt.getTime() - facility.slotMinutes * 60_000);
    const slots = await tx.$queryRaw<LockedSlot[]>`
      SELECT "id", "bookedCount" FROM "Slot"
      WHERE "facilityId" = ${facility.id}
        AND "startsAt" > (${utcParam(earliestStart)}::timestamptz AT TIME ZONE 'UTC')
        AND "startsAt" < (${utcParam(input.endsAt)}::timestamptz AT TIME ZONE 'UTC')
      ORDER BY "id"
      FOR UPDATE`;

    let cancelled = 0;
    for (const slot of slots) {
      const active = await tx.booking.findMany({
        where: { slotId: slot.id, status: "BOOKED" },
        select: { id: true, visitorCount: true },
      });
      if (active.length === 0) continue;
      const released = active.reduce((sum, b) => sum + b.visitorCount, 0);
      await tx.booking.updateMany({
        where: { id: { in: active.map((b) => b.id) } },
        data: { status: "CANCELLED", cancelledAt: now, cancelReason: `Viện đóng cửa: ${input.reason}` },
      });
      await tx.slot.update({ where: { id: slot.id }, data: { bookedCount: { decrement: released } } });
      cancelled += active.length;
    }
    return { closure, cancelled };
  }, TX_OPTIONS);
}

// ---------------------------------------------------------------------------
// Read models
// ---------------------------------------------------------------------------

export type SlotView = {
  startsAt: Date;
  bookedCount: number;
  remaining: number;
  closed: boolean;
  past: boolean;
};

type FacilityWithHours = Facility & { openingHours: OpeningHours[] };

/** Availability for consecutive local dates, read with two queries. */
export async function getSlotsForDates(
  db: Db,
  facility: FacilityWithHours,
  dates: LocalDate[],
  now: Date = new Date(),
): Promise<Map<LocalDate, SlotView[]>> {
  const result = new Map<LocalDate, SlotView[]>();
  if (dates.length === 0) return result;
  const rules = rulesOf(facility);
  const sorted = [...dates].sort();
  const rangeStart = startOfLocalDay(sorted[0], rules.timezone);
  const rangeEnd = startOfLocalDay(addLocalDays(sorted.at(-1)!, 1), rules.timezone);

  const [rows, closures] = await Promise.all([
    db.slot.findMany({ where: { facilityId: facility.id, startsAt: { gte: rangeStart, lt: rangeEnd } } }),
    db.closure.findMany({ where: { facilityId: facility.id, startsAt: { lt: rangeEnd }, endsAt: { gt: rangeStart } } }),
  ]);
  const counts = new Map(rows.map((r) => [r.startsAt.getTime(), r.bookedCount]));

  for (const date of dates) {
    result.set(
      date,
      slotStartsForDate(rules, facility.openingHours, date).map((startsAt) => {
        const bookedCount = counts.get(startsAt.getTime()) ?? 0;
        return {
          startsAt,
          bookedCount,
          remaining: remainingCapacity(rules, bookedCount),
          closed: isClosed(rules, startsAt, closures),
          past: startsAt.getTime() <= now.getTime(),
        };
      }),
    );
  }
  return result;
}

export async function getDaySlots(
  db: Db,
  facility: FacilityWithHours,
  date: LocalDate,
  now: Date = new Date(),
): Promise<SlotView[]> {
  return (await getSlotsForDates(db, facility, [date], now)).get(date) ?? [];
}

export function isBookable(slot: SlotView): boolean {
  return !slot.closed && !slot.past && slot.remaining > 0;
}

export async function getFacility(db: Db) {
  // The app runs one facility; the schema already supports more.
  return db.facility.findFirstOrThrow({ include: { openingHours: true } });
}

export function todayIn(facility: Facility, now: Date = new Date()): LocalDate {
  return toLocalDate(now, facility.timezone);
}
