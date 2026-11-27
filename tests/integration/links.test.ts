import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { requestLink, reviewLink } from "@/lib/links/service";
import { isBookingError } from "@/lib/booking/errors";
import { seedFixture, testDb, truncateAll } from "../helpers/db";

const db = testDb();

async function errorCode(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (e) {
    if (isBookingError(e)) return e.code;
    throw e;
  }
  throw new Error("expected a BookingError");
}

beforeEach(() => truncateAll(db));
afterAll(() => db.$disconnect());

describe("family links", () => {
  it("matches a resident by name and room, ignoring case and extra spaces", async () => {
    const { facility } = await seedFixture(db, 0);
    await db.resident.create({ data: { facilityId: facility.id, fullName: "Trần Thị Mai", room: "A12" } });
    const user = await db.user.create({ data: { email: "f@test.vn", passwordHash: "x", fullName: "F" } });

    const link = await requestLink(db, {
      userId: user.id,
      residentName: "  trần   thị MAI ",
      room: "a12",
      relationship: "Cháu",
    });
    expect(link.status).toBe("PENDING");
    expect(
      await errorCode(
        requestLink(db, { userId: user.id, residentName: "Trần Thị Mai", room: "A12", relationship: "Cháu" }),
      ),
    ).toBe("LINK_PENDING");
  });

  it("does not reveal residents that do not match exactly", async () => {
    const { facility } = await seedFixture(db, 0);
    await db.resident.create({ data: { facilityId: facility.id, fullName: "Trần Thị Mai", room: "A12" } });
    const user = await db.user.create({ data: { email: "f@test.vn", passwordHash: "x", fullName: "F" } });
    expect(
      await errorCode(
        requestLink(db, { userId: user.id, residentName: "Trần Thị Mai", room: "A13", relationship: "Con" }),
      ),
    ).toBe("RESIDENT_NOT_FOUND");
  });

  it("staff approve or reject once; a rejected family can ask again", async () => {
    const { facility, staff } = await seedFixture(db, 0);
    await db.resident.create({ data: { facilityId: facility.id, fullName: "Lê Văn Bảy", room: "B3" } });
    const user = await db.user.create({ data: { email: "f@test.vn", passwordHash: "x", fullName: "F" } });
    const ask = () => requestLink(db, { userId: user.id, residentName: "Lê Văn Bảy", room: "B3", relationship: "Con" });

    const first = await ask();
    await reviewLink(db, { linkId: first.id, staffId: staff.id, approve: false });
    expect(await errorCode(reviewLink(db, { linkId: first.id, staffId: staff.id, approve: true }))).toBe(
      "LINK_NOT_FOUND",
    );

    const again = await ask();
    expect(again.status).toBe("PENDING");
    await reviewLink(db, { linkId: again.id, staffId: staff.id, approve: true });
    const approved = await db.familyLink.findUniqueOrThrow({ where: { id: again.id } });
    expect(approved).toMatchObject({ status: "APPROVED", reviewedById: staff.id });
    expect(await errorCode(ask())).toBe("LINK_ALREADY_APPROVED");
  });
});
