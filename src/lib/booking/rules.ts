/**
 * Pure booking rules: no database, no clock. Everything takes `now` and the
 * facility configuration as arguments so it can be unit-tested exhaustively.
 */
import { addLocalDays, localDateTimeToUtc, minutesToHHmm, toLocalDate, weekdayOf, type LocalDate } from "@/lib/time";
import { BookingError, type BookingErrorCode } from "./errors";

export type FacilityRules = {
  timezone: string;
  slotMinutes: number;
  slotCapacity: number;
  maxVisitorsPerBooking: number;
  bookingWindowDays: number;
  cancelCutoffMinutes: number;
};

export type OpeningWindow = { weekday: number; startMinute: number; endMinute: number };
export type ClosureWindow = { startsAt: Date; endsAt: Date };

export const DEFAULT_RULES: FacilityRules = {
  timezone: "Asia/Ho_Chi_Minh",
  slotMinutes: 30,
  slotCapacity: 6,
  maxVisitorsPerBooking: 3,
  bookingWindowDays: 14,
  cancelCutoffMinutes: 120,
};

/** 9:00–11:00 and 14:30–17:00 every day of the week. */
export const DEFAULT_OPENING_HOURS: OpeningWindow[] = Array.from({ length: 7 }, (_, weekday) => [
  { weekday, startMinute: 9 * 60, endMinute: 11 * 60 },
  { weekday, startMinute: 14 * 60 + 30, endMinute: 17 * 60 },
]).flat();

/** Slot start times (UTC) for one local date. A slot must fit fully inside a window. */
export function slotStartsForDate(rules: FacilityRules, hours: OpeningWindow[], date: LocalDate): Date[] {
  const weekday = weekdayOf(date);
  const minutes = new Set<number>();
  for (const w of hours) {
    if (w.weekday !== weekday) continue;
    for (let m = w.startMinute; m + rules.slotMinutes <= w.endMinute; m += rules.slotMinutes) {
      minutes.add(m);
    }
  }
  return [...minutes].sort((a, b) => a - b).map((m) => localDateTimeToUtc(date, m, rules.timezone));
}

export function slotEnd(rules: FacilityRules, startsAt: Date): Date {
  return new Date(startsAt.getTime() + rules.slotMinutes * 60_000);
}

/** True if the slot [start, end) overlaps any closure [startsAt, endsAt). */
export function isClosed(rules: FacilityRules, startsAt: Date, closures: ClosureWindow[]): boolean {
  const end = slotEnd(rules, startsAt).getTime();
  const start = startsAt.getTime();
  return closures.some((c) => c.startsAt.getTime() < end && c.endsAt.getTime() > start);
}

/** Local dates that can be booked: today … today + bookingWindowDays. */
export function bookableDates(rules: FacilityRules, now: Date): LocalDate[] {
  const today = toLocalDate(now, rules.timezone);
  return Array.from({ length: rules.bookingWindowDays + 1 }, (_, i) => addLocalDays(today, i));
}

export function lastBookableDate(rules: FacilityRules, now: Date): LocalDate {
  return addLocalDays(toLocalDate(now, rules.timezone), rules.bookingWindowDays);
}

/**
 * Checks a booking request against every time and size rule.
 * Returns the first violated rule, or null. Capacity is checked separately
 * because it must be read under a row lock.
 */
export function checkBookingRequest(input: {
  rules: FacilityRules;
  hours: OpeningWindow[];
  closures: ClosureWindow[];
  now: Date;
  startsAt: Date;
  visitorCount: number;
}): BookingErrorCode | null {
  const { rules, hours, closures, now, startsAt, visitorCount } = input;

  if (!Number.isInteger(visitorCount) || visitorCount < 1 || visitorCount > rules.maxVisitorsPerBooking) {
    return "INVALID_VISITOR_COUNT";
  }
  if (startsAt.getTime() <= now.getTime()) return "SLOT_IN_PAST";

  const date = toLocalDate(startsAt, rules.timezone);
  if (date > lastBookableDate(rules, now)) return "TOO_FAR_AHEAD";

  const valid = slotStartsForDate(rules, hours, date).some((s) => s.getTime() === startsAt.getTime());
  if (!valid) return "NOT_OPEN";

  if (isClosed(rules, startsAt, closures)) return "CLOSED";
  return null;
}

/** Throwing variant with a precise message for the visitor-count rule. */
export function assertBookingRequest(input: Parameters<typeof checkBookingRequest>[0]): void {
  const code = checkBookingRequest(input);
  if (!code) return;
  if (code === "INVALID_VISITOR_COUNT") {
    throw new BookingError(code, `Mỗi lượt đặt được từ 1 đến ${input.rules.maxVisitorsPerBooking} khách.`);
  }
  if (code === "TOO_FAR_AHEAD") {
    throw new BookingError(code, `Chỉ được đặt trước tối đa ${input.rules.bookingWindowDays} ngày.`);
  }
  throw new BookingError(code);
}

export function hasCapacity(rules: FacilityRules, bookedCount: number, visitorCount: number): boolean {
  return bookedCount + visitorCount <= rules.slotCapacity;
}

export function remainingCapacity(rules: FacilityRules, bookedCount: number): number {
  return Math.max(0, rules.slotCapacity - bookedCount);
}

/** Cancelling is allowed until `cancelCutoffMinutes` before the visit. */
export function canCancel(rules: FacilityRules, now: Date, startsAt: Date): boolean {
  return now.getTime() <= startsAt.getTime() - rules.cancelCutoffMinutes * 60_000;
}

export function cancelDeadline(rules: FacilityRules, startsAt: Date): Date {
  return new Date(startsAt.getTime() - rules.cancelCutoffMinutes * 60_000);
}

/** Check-in is allowed any time on the local day of the visit. */
export function canCheckIn(rules: FacilityRules, now: Date, startsAt: Date): boolean {
  return toLocalDate(now, rules.timezone) === toLocalDate(startsAt, rules.timezone);
}

/** A visitor can be marked as a no-show once their slot has ended. */
export function canMarkNoShow(rules: FacilityRules, now: Date, startsAt: Date): boolean {
  return now.getTime() >= slotEnd(rules, startsAt).getTime();
}

/** Human-readable summary of opening windows, e.g. "09:00–11:00, 14:30–17:00". */
export function describeWindows(windows: OpeningWindow[]): string {
  if (windows.length === 0) return "Không nhận khách";
  return [...windows]
    .sort((a, b) => a.startMinute - b.startMinute)
    .map((w) => `${minutesToHHmm(w.startMinute)}–${minutesToHHmm(w.endMinute)}`)
    .join(", ");
}
