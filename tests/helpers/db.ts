import "dotenv/config";

export function testDatabaseUrl(): string {
  return process.env.DATABASE_URL_TEST || "postgresql://visit:visit@localhost:5432/visit_booking_test";
}
import { createPrismaClient, type Db } from "@/lib/db";
import { DEFAULT_OPENING_HOURS, DEFAULT_RULES } from "@/lib/booking/rules";

export function testDb(): Db {
  return createPrismaClient(testDatabaseUrl());
}

export async function truncateAll(db: Db) {
  await db.$executeRawUnsafe(
    `TRUNCATE "Booking", "Slot", "FamilyLink", "Resident", "Closure", "OpeningHours", "Session", "User", "Facility" RESTART IDENTITY CASCADE`,
  );
}

/** A facility with the default rules, one staff member and `familyCount` families,
 *  each approved for their own resident. */
export async function seedFixture(db: Db, familyCount = 1) {
  const facility = await db.facility.create({
    data: {
      name: "Viện Test",
      address: "Đà Nẵng",
      ...DEFAULT_RULES,
      openingHours: { create: DEFAULT_OPENING_HOURS },
    },
    include: { openingHours: true },
  });
  const staff = await db.user.create({
    data: { email: "staff@test.vn", passwordHash: "x", fullName: "Nhân viên", role: "STAFF" },
  });
  const families = [];
  for (let i = 0; i < familyCount; i++) {
    const user = await db.user.create({
      data: { email: `family${i}@test.vn`, passwordHash: "x", fullName: `Người nhà ${i}` },
    });
    const resident = await db.resident.create({
      data: { facilityId: facility.id, fullName: `Cư dân ${i}`, room: `P${100 + i}` },
    });
    await db.familyLink.create({
      data: { userId: user.id, residentId: resident.id, relationship: "Con", status: "APPROVED" },
    });
    families.push({ user, resident });
  }
  return { facility, staff, families };
}
