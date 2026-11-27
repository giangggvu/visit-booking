/**
 * Demo data: one fictional nursing home, 10 residents with made-up names,
 * 2 staff members, 3 approved family accounts and a few bookings.
 * Safe to run again: it wipes the tables first.
 *
 *   npm run db:seed
 */
import "dotenv/config";
import { createPrismaClient, DEFAULT_DATABASE_URL } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth/password";
import { DEFAULT_OPENING_HOURS, DEFAULT_RULES, slotStartsForDate } from "../src/lib/booking/rules";
import { createBooking } from "../src/lib/booking/service";
import { generateBookingCode } from "../src/lib/booking/code";
import { addLocalDays, localDateTimeToUtc, toLocalDate } from "../src/lib/time";

export const DEMO_PASSWORD = "hentham123";

const db = createPrismaClient(process.env.DATABASE_URL || DEFAULT_DATABASE_URL);

async function main() {
  await db.$executeRawUnsafe(
    `TRUNCATE "Booking", "Slot", "FamilyLink", "Resident", "Closure", "OpeningHours", "Session", "User", "Facility" CASCADE`,
  );

  const facility = await db.facility.create({
    data: {
      name: "Viện Dưỡng lão An Khang",
      address: "12 Đường Hoà Bình, Hải Châu, Đà Nẵng (địa chỉ giả định)",
      ...DEFAULT_RULES,
      openingHours: { create: DEFAULT_OPENING_HOURS },
    },
    include: { openingHours: true },
  });

  const residentData: [string, string][] = [
    ["Nguyễn Thị Hồng", "A101"],
    ["Trần Văn Phúc", "A102"],
    ["Lê Thị Mai", "A103"],
    ["Phạm Văn Lộc", "A201"],
    ["Hoàng Thị Cúc", "A202"],
    ["Võ Văn Thành", "B101"],
    ["Đặng Thị Sen", "B102"],
    ["Bùi Văn Hải", "B201"],
    ["Đỗ Thị Lan", "B202"],
    ["Huỳnh Văn Tâm", "B203"],
  ];
  const residents = await Promise.all(
    residentData.map(([fullName, room]) => db.resident.create({ data: { facilityId: facility.id, fullName, room } })),
  );

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const [staff1] = await Promise.all([
    db.user.create({ data: { email: "nhanvien1@hentham.vn", fullName: "Nguyễn Thu Hà", passwordHash, role: "STAFF" } }),
    db.user.create({
      data: { email: "nhanvien2@hentham.vn", fullName: "Trần Minh Quân", passwordHash, role: "STAFF" },
    }),
  ]);

  const family = await Promise.all(
    [
      { email: "lan@example.com", fullName: "Nguyễn Thị Ngọc Lan", phone: "0905123456" },
      { email: "minh@example.com", fullName: "Trần Quang Minh", phone: "0912345678" },
      { email: "thao@example.com", fullName: "Lê Phương Thảo", phone: null },
    ].map((u) => db.user.create({ data: { ...u, passwordHash } })),
  );

  const approve = (userId: string, residentId: string, relationship: string) =>
    db.familyLink.create({
      data: { userId, residentId, relationship, status: "APPROVED", reviewedById: staff1.id, reviewedAt: new Date() },
    });
  await approve(family[0].id, residents[0].id, "Con");
  await approve(family[0].id, residents[3].id, "Cháu"); // Lan visits two residents → sees step 1
  await approve(family[1].id, residents[1].id, "Con");
  await approve(family[2].id, residents[2].id, "Cháu");
  // One request waiting for staff.
  await db.familyLink.create({ data: { userId: family[2].id, residentId: residents[4].id, relationship: "Cháu" } });

  // Closures: an afternoon a few days ahead and New Year's Day.
  const today = toLocalDate(new Date(), facility.timezone);
  const inFiveDays = addLocalDays(today, 5);
  await db.closure.create({
    data: {
      facilityId: facility.id,
      startsAt: localDateTimeToUtc(inFiveDays, 14 * 60, facility.timezone),
      endsAt: localDateTimeToUtc(inFiveDays, 17 * 60, facility.timezone),
      reason: "Phun khử khuẩn định kỳ",
    },
  });
  const newYear = `${Number(today.slice(0, 4)) + (today.slice(5) > "01-01" ? 1 : 0)}-01-01`;
  await db.closure.create({
    data: {
      facilityId: facility.id,
      startsAt: localDateTimeToUtc(newYear, 0, facility.timezone),
      endsAt: localDateTimeToUtc(addLocalDays(newYear, 1), 0, facility.timezone),
      reason: "Tết Dương lịch",
    },
  });

  // Today's visits for the front-desk screen. Inserted directly so they exist
  // whatever time the seed runs; counts are kept consistent by hand.
  const todaySlots = slotStartsForDate(facility, facility.openingHours, today);
  const todayPlan: {
    slot: number;
    user: number;
    resident: number;
    visitors: number;
    status: "BOOKED" | "CHECKED_IN";
  }[] = [
    { slot: 0, user: 0, resident: 0, visitors: 2, status: "CHECKED_IN" },
    { slot: 0, user: 1, resident: 1, visitors: 3, status: "BOOKED" },
    { slot: 5, user: 2, resident: 2, visitors: 1, status: "BOOKED" },
    { slot: 6, user: 0, resident: 3, visitors: 2, status: "BOOKED" },
  ];
  for (const p of todayPlan) {
    const startsAt = todaySlots[p.slot];
    const slot = await db.slot.upsert({
      where: { facilityId_startsAt: { facilityId: facility.id, startsAt } },
      create: { facilityId: facility.id, startsAt, bookedCount: p.visitors },
      update: { bookedCount: { increment: p.visitors } },
    });
    await db.booking.create({
      data: {
        code: generateBookingCode(),
        slotId: slot.id,
        userId: family[p.user].id,
        residentId: residents[p.resident].id,
        visitorCount: p.visitors,
        status: p.status,
        checkedInAt: p.status === "CHECKED_IN" ? new Date() : null,
      },
    });
  }

  // Upcoming visits go through the real booking service, rules and all.
  const book = async (dayOffset: number, slotIndex: number, user: number, resident: number, visitors: number) => {
    const date = addLocalDays(today, dayOffset);
    const startsAt = slotStartsForDate(facility, facility.openingHours, date)[slotIndex];
    await createBooking(db, {
      userId: family[user].id,
      residentId: residents[resident].id,
      startsAt,
      visitorCount: visitors,
    });
  };
  await book(1, 1, 0, 0, 2);
  await book(2, 4, 1, 1, 3);
  await book(2, 4, 2, 2, 3); // fills the 14:30 slot completely (3 + 3 = 6)
  await book(3, 0, 0, 3, 1);
  await book(7, 6, 2, 2, 2);

  // A cancelled one, for history.
  const date = addLocalDays(today, 4);
  const startsAt = slotStartsForDate(facility, facility.openingHours, date)[2];
  const cancelled = await createBooking(db, {
    userId: family[1].id,
    residentId: residents[1].id,
    startsAt,
    visitorCount: 1,
  });
  await db.$transaction([
    db.booking.update({
      where: { id: cancelled.id },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "Người nhà huỷ" },
    }),
    db.slot.update({ where: { id: cancelled.slotId }, data: { bookedCount: { decrement: 1 } } }),
  ]);

  console.log(`Seeded "${facility.name}".`);
  console.log(`Staff:  nhanvien1@hentham.vn / ${DEMO_PASSWORD}`);
  console.log(`Family: lan@example.com, minh@example.com, thao@example.com / ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
