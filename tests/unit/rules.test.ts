import { describe, expect, it } from "vitest";
import {
  bookableDates,
  canCancel,
  canCheckIn,
  canMarkNoShow,
  checkBookingRequest,
  DEFAULT_OPENING_HOURS,
  DEFAULT_RULES,
  describeWindows,
  hasCapacity,
  isClosed,
  remainingCapacity,
  slotStartsForDate,
  type OpeningWindow,
} from "@/lib/booking/rules";
import { formatTime, localDateTimeToUtc } from "@/lib/time";

const rules = DEFAULT_RULES;
const hours = DEFAULT_OPENING_HOURS;
// Monday 23/11/2026, 08:00 in Ho Chi Minh City (01:00 UTC).
const now = new Date("2026-11-23T01:00:00Z");
const at = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return localDateTimeToUtc(date, h * 60 + m);
};
const request = (startsAt: Date, visitorCount = 1, closures: { startsAt: Date; endsAt: Date }[] = []) =>
  checkBookingRequest({ rules, hours, closures, now, startsAt, visitorCount });

describe("opening hours → slots", () => {
  it("splits 9:00–11:00 and 14:30–17:00 into 30-minute slots", () => {
    const slots = slotStartsForDate(rules, hours, "2026-11-23").map((d) => formatTime(d));
    expect(slots).toEqual(["09:00", "09:30", "10:00", "10:30", "14:30", "15:00", "15:30", "16:00", "16:30"]);
  });

  it("stores slots as UTC (Ho Chi Minh is UTC+7)", () => {
    expect(slotStartsForDate(rules, hours, "2026-11-23")[0].toISOString()).toBe("2026-11-23T02:00:00.000Z");
  });

  it("follows the weekday configuration", () => {
    const sundayClosed: OpeningWindow[] = hours.filter((h) => h.weekday !== 0);
    expect(slotStartsForDate(rules, sundayClosed, "2026-11-29")).toEqual([]); // Sunday
    expect(slotStartsForDate(rules, sundayClosed, "2026-11-30")).toHaveLength(9); // Monday
  });

  it("drops a trailing slot that does not fit in the window", () => {
    const odd: OpeningWindow[] = [{ weekday: 1, startMinute: 9 * 60, endMinute: 10 * 60 + 15 }];
    expect(slotStartsForDate(rules, odd, "2026-11-23").map((d) => formatTime(d))).toEqual(["09:00", "09:30"]);
  });

  it("uses the configured slot length", () => {
    expect(slotStartsForDate({ ...rules, slotMinutes: 60 }, hours, "2026-11-23")).toHaveLength(4);
  });

  it("describes windows for people", () => {
    expect(describeWindows(hours.filter((h) => h.weekday === 1))).toBe("09:00–11:00, 14:30–17:00");
    expect(describeWindows([])).toBe("Không nhận khách");
  });
});

describe("capacity: 6 visitors per slot", () => {
  it("allows filling a slot exactly", () => {
    expect(hasCapacity(rules, 3, 3)).toBe(true);
    expect(hasCapacity(rules, 5, 1)).toBe(true);
  });
  it("refuses anything that would exceed it", () => {
    expect(hasCapacity(rules, 6, 1)).toBe(false);
    expect(hasCapacity(rules, 4, 3)).toBe(false);
  });
  it("reports remaining places, never negative", () => {
    expect(remainingCapacity(rules, 2)).toBe(4);
    expect(remainingCapacity(rules, 9)).toBe(0);
  });
});

describe("visitors per booking: 1 to 3", () => {
  const slot = at("2026-11-24", "09:00");
  it.each([1, 2, 3])("accepts %i", (n) => expect(request(slot, n)).toBeNull());
  it.each([0, 4, -1, 1.5])("rejects %d", (n) => expect(request(slot, n)).toBe("INVALID_VISITOR_COUNT"));
});

describe("booking window: up to 14 days ahead", () => {
  it("accepts a slot later today", () => expect(request(at("2026-11-23", "09:00"))).toBeNull());
  it("accepts the 14th day", () => expect(request(at("2026-12-07", "16:30"))).toBeNull());
  it("rejects the 15th day", () => expect(request(at("2026-12-08", "09:00"))).toBe("TOO_FAR_AHEAD"));
  it("rejects a slot that has started", () => {
    const n = new Date("2026-11-23T02:00:00Z"); // exactly 09:00 local
    expect(checkBookingRequest({ rules, hours, closures: [], now: n, startsAt: n, visitorCount: 1 })).toBe(
      "SLOT_IN_PAST",
    );
  });
  it("lists today plus 14 days", () => {
    const dates = bookableDates(rules, now);
    expect(dates).toHaveLength(15);
    expect(dates[0]).toBe("2026-11-23");
    expect(dates.at(-1)).toBe("2026-12-07");
  });
  it("uses the local date, not the UTC date", () => {
    // 23:30 local on 23/11 is still 16:30 UTC on 23/11; 00:30 local on 24/11 is 17:30 UTC on 23/11.
    expect(bookableDates(rules, new Date("2026-11-23T17:30:00Z"))[0]).toBe("2026-11-24");
  });
});

describe("only real slots can be booked", () => {
  it("rejects a time outside opening hours", () => expect(request(at("2026-11-24", "12:00"))).toBe("NOT_OPEN"));
  it("rejects a time not aligned to a slot", () => expect(request(at("2026-11-24", "09:10"))).toBe("NOT_OPEN"));
  it("rejects the closing time itself", () => expect(request(at("2026-11-24", "11:00"))).toBe("NOT_OPEN"));
});

describe("closures", () => {
  const day = { startsAt: at("2026-11-25", "00:00"), endsAt: at("2026-11-26", "00:00") };
  const afternoon = { startsAt: at("2026-11-24", "14:00"), endsAt: at("2026-11-24", "15:15") };

  it("blocks every slot on a closed day", () => {
    expect(request(at("2026-11-25", "09:00"), 1, [day])).toBe("CLOSED");
    expect(request(at("2026-11-25", "16:30"), 1, [day])).toBe("CLOSED");
  });
  it("blocks slots that overlap a partial closure", () => {
    expect(isClosed(rules, at("2026-11-24", "14:30"), [afternoon])).toBe(true);
    expect(isClosed(rules, at("2026-11-24", "15:00"), [afternoon])).toBe(true); // 15:00–15:30 overlaps 15:15
  });
  it("leaves slots outside the closure open", () => {
    expect(isClosed(rules, at("2026-11-24", "15:30"), [afternoon])).toBe(false);
    expect(request(at("2026-11-26", "09:00"), 1, [day])).toBeNull(); // end is exclusive
  });
});

describe("cancellation: at least 2 hours before", () => {
  const slot = at("2026-11-23", "14:30");
  it("allows cancelling exactly 2 hours before", () => {
    expect(canCancel(rules, at("2026-11-23", "12:30"), slot)).toBe(true);
  });
  it("refuses 1 minute later", () => {
    expect(canCancel(rules, at("2026-11-23", "12:31"), slot)).toBe(false);
  });
  it("follows the configured cutoff", () => {
    expect(canCancel({ ...rules, cancelCutoffMinutes: 24 * 60 }, now, slot)).toBe(false);
  });
});

describe("front desk", () => {
  const slot = at("2026-11-23", "09:00");
  it("checks in only on the day of the visit", () => {
    expect(canCheckIn(rules, now, slot)).toBe(true);
    expect(canCheckIn(rules, at("2026-11-22", "23:59"), slot)).toBe(false);
    expect(canCheckIn(rules, at("2026-11-24", "00:00"), slot)).toBe(false);
  });
  it("marks no-shows only after the slot has ended", () => {
    expect(canMarkNoShow(rules, at("2026-11-23", "09:29"), slot)).toBe(false);
    expect(canMarkNoShow(rules, at("2026-11-23", "09:30"), slot)).toBe(true);
  });
});
