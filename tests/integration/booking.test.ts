/**
 * Booking service against a real Postgres database.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  cancelBooking,
  checkInByCode,
  createBooking,
  createClosure,
  getDaySlots,
  markNoShow,
} from "@/lib/booking/service";
import { isBookingError } from "@/lib/booking/errors";
import { localDateTimeToUtc } from "@/lib/time";
import { seedFixture, testDb, truncateAll } from "../helpers/db";

const db = testDb();
// Monday 23/11/2026, 08:00 local.
const now = new Date("2026-11-23T01:00:00Z");
const at = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return localDateTimeToUtc(date, h * 60 + m);
};
const SLOT = at("2026-11-24", "09:00");

async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (e) {
    if (isBookingError(e)) return e.code;
    throw e;
  }
  throw new Error("expected a BookingError");
}

beforeEach(async () => {
  await truncateAll(db);
});
afterAll(async () => {
  await db.$disconnect();
});

describe("concurrency", () => {
  it("20 simultaneous 1-visitor bookings into a 6-place slot → exactly 6 succeed", async () => {
    const { families } = await seedFixture(db, 20);

    const results = await Promise.allSettled(
      families.map(({ user, resident }) =>
        createBooking(db, { userId: user.id, residentId: resident.id, startsAt: SLOT, visitorCount: 1 }, now),
      ),
    );

    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok).toHaveLength(6);
    expect(failed).toHaveLength(14);
    for (const f of failed) {
      expect(isBookingError(f.reason) && f.reason.code).toBe("SLOT_FULL");
      expect((f.reason as Error).message).toContain("đã đủ người");
    }

    const slot = await db.slot.findFirstOrThrow({ where: { startsAt: SLOT } });
    expect(slot.bookedCount).toBe(6);
    expect(await db.booking.count({ where: { slotId: slot.id, status: "BOOKED" } })).toBe(6);
  });

  it("mixed group sizes under contention never exceed capacity", async () => {
    const { families } = await seedFixture(db, 12);
    const results = await Promise.allSettled(
      families.map(({ user, resident }, i) =>
        createBooking(db, { userId: user.id, residentId: resident.id, startsAt: SLOT, visitorCount: (i % 3) + 1 }, now),
      ),
    );
    const slot = await db.slot.findFirstOrThrow({ where: { startsAt: SLOT } });
    const booked = await db.booking.aggregate({ where: { slotId: slot.id }, _sum: { visitorCount: true } });
    expect(slot.bookedCount).toBeLessThanOrEqual(6);
    expect(booked._sum.visitorCount).toBe(slot.bookedCount);
    expect(results.some((r) => r.status === "rejected")).toBe(true);
  });

  it("concurrent cancels of the same booking release capacity only once", async () => {
    const { families } = await seedFixture(db, 1);
    const { user, resident } = families[0];
    const booking = await createBooking(
      db,
      { userId: user.id, residentId: resident.id, startsAt: SLOT, visitorCount: 3 },
      now,
    );
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => cancelBooking(db, { bookingId: booking.id, userId: user.id }, now)),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const slot = await db.slot.findFirstOrThrow({ where: { startsAt: SLOT } });
    expect(slot.bookedCount).toBe(0);
  });
});

describe("createBooking", () => {
  it("creates the slot lazily and counts visitors", async () => {
    const { families } = await seedFixture(db, 2);
    const [a, b] = families;
    const first = await createBooking(
      db,
      { userId: a.user.id, residentId: a.resident.id, startsAt: SLOT, visitorCount: 3 },
      now,
    );
    await createBooking(db, { userId: b.user.id, residentId: b.resident.id, startsAt: SLOT, visitorCount: 2 }, now);

    expect(first.code).toMatch(/^[A-Z2-9]{6}$/);
    expect(await db.slot.count()).toBe(1);
    const slot = await db.slot.findFirstOrThrow();
    expect(slot.startsAt.toISOString()).toBe("2026-11-24T02:00:00.000Z");
    expect(slot.bookedCount).toBe(5);
  });

  it("refuses a group that does not fit the remaining places", async () => {
    const { families } = await seedFixture(db, 3);
    const [a, b, c] = families;
    await createBooking(db, { userId: a.user.id, residentId: a.resident.id, startsAt: SLOT, visitorCount: 3 }, now);
    await createBooking(db, { userId: b.user.id, residentId: b.resident.id, startsAt: SLOT, visitorCount: 2 }, now);
    expect(
      await errorCode(
        createBooking(db, { userId: c.user.id, residentId: c.resident.id, startsAt: SLOT, visitorCount: 2 }, now),
      ),
    ).toBe("SLOT_FULL");
    // …but one more visitor still fits.
    await createBooking(db, { userId: c.user.id, residentId: c.resident.id, startsAt: SLOT, visitorCount: 1 }, now);
  });

  it("only allows residents the family is approved for", async () => {
    const { families, facility } = await seedFixture(db, 1);
    const { user } = families[0];
    const other = await db.resident.create({ data: { facilityId: facility.id, fullName: "Khác", room: "P999" } });
    expect(
      await errorCode(
        createBooking(db, { userId: user.id, residentId: other.id, startsAt: SLOT, visitorCount: 1 }, now),
      ),
    ).toBe("LINK_NOT_APPROVED");

    await db.familyLink.create({ data: { userId: user.id, residentId: other.id, relationship: "Cháu" } }); // PENDING
    expect(
      await errorCode(
        createBooking(db, { userId: user.id, residentId: other.id, startsAt: SLOT, visitorCount: 1 }, now),
      ),
    ).toBe("LINK_NOT_APPROVED");
  });

  it("allows one booking per resident per slot", async () => {
    const { families, facility } = await seedFixture(db, 1);
    const { user, resident } = families[0];
    // A second relative of the same resident.
    const sibling = await db.user.create({ data: { email: "sib@test.vn", passwordHash: "x", fullName: "Em" } });
    await db.familyLink.create({
      data: { userId: sibling.id, residentId: resident.id, relationship: "Con", status: "APPROVED" },
    });

    await createBooking(db, { userId: user.id, residentId: resident.id, startsAt: SLOT, visitorCount: 1 }, now);
    expect(
      await errorCode(
        createBooking(db, { userId: sibling.id, residentId: resident.id, startsAt: SLOT, visitorCount: 1 }, now),
      ),
    ).toBe("RESIDENT_ALREADY_BOOKED");
    // A different slot is fine.
    await createBooking(
      db,
      { userId: sibling.id, residentId: resident.id, startsAt: at("2026-11-24", "09:30"), visitorCount: 1 },
      now,
    );
    expect(facility.id).toBeTruthy();
  });

  it("refuses inactive residents", async () => {
    const { families } = await seedFixture(db, 1);
    const { user, resident } = families[0];
    await db.resident.update({ where: { id: resident.id }, data: { active: false } });
    expect(
      await errorCode(
        createBooking(db, { userId: user.id, residentId: resident.id, startsAt: SLOT, visitorCount: 1 }, now),
      ),
    ).toBe("RESIDENT_INACTIVE");
  });

  it("applies time rules from the facility configuration", async () => {
    const { families, facility } = await seedFixture(db, 1);
    const { user, resident } = families[0];
    const book = (startsAt: Date, visitorCount = 1) =>
      errorCode(createBooking(db, { userId: user.id, residentId: resident.id, startsAt, visitorCount }, now));

    expect(await book(SLOT, 4)).toBe("INVALID_VISITOR_COUNT");
    expect(await book(at("2026-12-08", "09:00"))).toBe("TOO_FAR_AHEAD");
    expect(await book(at("2026-11-24", "12:00"))).toBe("NOT_OPEN");
    expect(await book(at("2026-11-22", "09:00"))).toBe("SLOT_IN_PAST");

    await db.facility.update({ where: { id: facility.id }, data: { maxVisitorsPerBooking: 4, slotCapacity: 10 } });
    await createBooking(db, { userId: user.id, residentId: resident.id, startsAt: SLOT, visitorCount: 4 }, now);
  });

  it("refuses closed periods", async () => {
    const { families, facility } = await seedFixture(db, 1);
    const { user, resident } = families[0];
    await db.closure.create({
      data: {
        facilityId: facility.id,
        startsAt: at("2026-11-24", "00:00"),
        endsAt: at("2026-11-25", "00:00"),
        reason: "Lễ",
      },
    });
    expect(
      await errorCode(
        createBooking(db, { userId: user.id, residentId: resident.id, startsAt: SLOT, visitorCount: 1 }, now),
      ),
    ).toBe("CLOSED");
  });
});

describe("cancelBooking", () => {
  it("releases the places in the same transaction", async () => {
    const { families } = await seedFixture(db, 1);
    const { user, resident } = families[0];
    const b = await createBooking(
      db,
      { userId: user.id, residentId: resident.id, startsAt: SLOT, visitorCount: 3 },
      now,
    );
    const cancelled = await cancelBooking(db, { bookingId: b.id, userId: user.id }, now);
    expect(cancelled.status).toBe("CANCELLED");
    expect((await db.slot.findFirstOrThrow()).bookedCount).toBe(0);
    // The resident can be booked into the same slot again.
    await createBooking(db, { userId: user.id, residentId: resident.id, startsAt: SLOT, visitorCount: 1 }, now);
  });

  it("refuses less than 2 hours before the visit", async () => {
    const { families } = await seedFixture(db, 1);
    const { user, resident } = families[0];
    const b = await createBooking(
      db,
      { userId: user.id, residentId: resident.id, startsAt: SLOT, visitorCount: 1 },
      now,
    );
    expect(await errorCode(cancelBooking(db, { bookingId: b.id, userId: user.id }, at("2026-11-24", "07:01")))).toBe(
      "CANCEL_TOO_LATE",
    );
    await cancelBooking(db, { bookingId: b.id, userId: user.id }, at("2026-11-24", "07:00"));
  });

  it("does not let one family cancel another family's booking", async () => {
    const { families } = await seedFixture(db, 2);
    const [a, b] = families;
    const booking = await createBooking(
      db,
      { userId: a.user.id, residentId: a.resident.id, startsAt: SLOT, visitorCount: 1 },
      now,
    );
    expect(await errorCode(cancelBooking(db, { bookingId: booking.id, userId: b.user.id }, now))).toBe(
      "BOOKING_NOT_FOUND",
    );
  });
});

describe("front desk", () => {
  it("checks in by code on the day, once", async () => {
    const { families } = await seedFixture(db, 1);
    const { user, resident } = families[0];
    const b = await createBooking(
      db,
      { userId: user.id, residentId: resident.id, startsAt: SLOT, visitorCount: 2 },
      now,
    );

    expect(await errorCode(checkInByCode(db, b.code, now))).toBe("CHECKIN_WRONG_DAY");
    const dayOf = at("2026-11-24", "08:50");
    const lower = `${b.code.slice(0, 3).toLowerCase()}-${b.code.slice(3).toLowerCase()}`;
    const checked = await checkInByCode(db, lower, dayOf);
    expect(checked.status).toBe("CHECKED_IN");
    expect(await errorCode(checkInByCode(db, b.code, dayOf))).toBe("CHECKIN_NOT_ALLOWED");
    expect(await errorCode(checkInByCode(db, "ZZZZZZ", dayOf))).toBe("BOOKING_NOT_FOUND");
  });

  it("marks no-shows only after the slot ends", async () => {
    const { families } = await seedFixture(db, 1);
    const { user, resident } = families[0];
    const b = await createBooking(
      db,
      { userId: user.id, residentId: resident.id, startsAt: SLOT, visitorCount: 1 },
      now,
    );
    expect(await errorCode(markNoShow(db, b.id, at("2026-11-24", "09:15")))).toBe("NO_SHOW_TOO_EARLY");
    await markNoShow(db, b.id, at("2026-11-24", "09:30"));
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("NO_SHOW");
  });
});

describe("closures", () => {
  it("cancels overlapping bookings and frees their places", async () => {
    const { families, facility } = await seedFixture(db, 2);
    const [a, b] = families;
    const inside = await createBooking(
      db,
      { userId: a.user.id, residentId: a.resident.id, startsAt: SLOT, visitorCount: 3 },
      now,
    );
    const outside = await createBooking(
      db,
      { userId: b.user.id, residentId: b.resident.id, startsAt: at("2026-11-24", "14:30"), visitorCount: 1 },
      now,
    );

    const { cancelled } = await createClosure(
      db,
      {
        facilityId: facility.id,
        startsAt: at("2026-11-24", "08:45"),
        endsAt: at("2026-11-24", "12:00"),
        reason: "Phun khử khuẩn",
      },
      now,
    );
    expect(cancelled).toBe(1);
    const after = await db.booking.findUniqueOrThrow({ where: { id: inside.id }, include: { slot: true } });
    expect(after.status).toBe("CANCELLED");
    expect(after.cancelReason).toContain("Phun khử khuẩn");
    expect(after.slot.bookedCount).toBe(0);
    expect((await db.booking.findUniqueOrThrow({ where: { id: outside.id } })).status).toBe("BOOKED");
  });

  it("rejects an end before the start", async () => {
    const { facility } = await seedFixture(db, 0);
    expect(
      await errorCode(createClosure(db, { facilityId: facility.id, startsAt: SLOT, endsAt: SLOT, reason: "x" }, now)),
    ).toBe("INVALID_CLOSURE");
  });
});

describe("availability", () => {
  it("shows remaining places, closures and past slots for a day", async () => {
    const { families, facility } = await seedFixture(db, 1);
    const { user, resident } = families[0];
    await createBooking(db, { userId: user.id, residentId: resident.id, startsAt: SLOT, visitorCount: 2 }, now);
    await db.closure.create({
      data: {
        facilityId: facility.id,
        startsAt: at("2026-11-24", "16:00"),
        endsAt: at("2026-11-24", "17:00"),
        reason: "Họp",
      },
    });

    const slots = await getDaySlots(db, facility, "2026-11-24", now);
    expect(slots).toHaveLength(9);
    expect(slots[0]).toMatchObject({ remaining: 4, closed: false, past: false });
    expect(slots.filter((s) => s.closed)).toHaveLength(2);

    const today = await getDaySlots(db, facility, "2026-11-23", at("2026-11-23", "10:00"));
    expect(today.filter((s) => s.past)).toHaveLength(3); // 09:00, 09:30, 10:00
  });
});
