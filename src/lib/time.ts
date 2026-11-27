import { addDays, format as formatDate, parseISO } from "date-fns";
import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import { vi } from "date-fns/locale";

/** Default facility time zone. Everything in the database is UTC. */
export const DEFAULT_TZ = "Asia/Ho_Chi_Minh";

/** A calendar date in the facility's time zone, formatted yyyy-MM-dd. */
export type LocalDate = string;

const LOCAL_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isLocalDate(value: string): value is LocalDate {
  if (!LOCAL_DATE_RE.test(value)) return false;
  const d = parseISO(value);
  return !Number.isNaN(d.getTime()) && formatDate(d, "yyyy-MM-dd") === value;
}

/** The local calendar date of an instant, in the given time zone. */
export function toLocalDate(instant: Date, tz: string = DEFAULT_TZ): LocalDate {
  return formatInTimeZone(instant, tz, "yyyy-MM-dd");
}

/** UTC instant for `minutes` after local midnight on `date`. */
export function localDateTimeToUtc(date: LocalDate, minutes: number, tz: string = DEFAULT_TZ): Date {
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return fromZonedTime(`${date}T${hh}:${mm}:00`, tz);
}

/** Start of the local day as a UTC instant. */
export function startOfLocalDay(date: LocalDate, tz: string = DEFAULT_TZ): Date {
  return localDateTimeToUtc(date, 0, tz);
}

/** Weekday (0 = Sunday) of a local date. Independent of the server time zone. */
export function weekdayOf(date: LocalDate): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addLocalDays(date: LocalDate, days: number): LocalDate {
  const [y, m, d] = date.split("-").map(Number);
  const next = addDays(new Date(Date.UTC(y, m - 1, d)), days);
  return next.toISOString().slice(0, 10);
}

/** Minutes after local midnight of an instant. */
export function minutesOfDay(instant: Date, tz: string = DEFAULT_TZ): number {
  const z = toZonedTime(instant, tz);
  return z.getHours() * 60 + z.getMinutes();
}

export function minutesToHHmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** "14:30" → 870. Returns null for anything that is not a valid 24h time. */
export function hhmmToMinutes(value: string): number | null {
  const m = /^([01]?\d|2[0-3])[:hH]([0-5]\d)$/.exec(value.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

// ---- Display helpers (Vietnamese) -----------------------------------------

export function formatTime(instant: Date, tz: string = DEFAULT_TZ): string {
  return formatInTimeZone(instant, tz, "HH:mm");
}

/** "Thứ Năm, 26/11/2026" */
export function formatLongDate(instant: Date, tz: string = DEFAULT_TZ): string {
  const s = formatInTimeZone(instant, tz, "EEEE, dd/MM/yyyy", { locale: vi });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatLocalDateLong(date: LocalDate, tz: string = DEFAULT_TZ): string {
  return formatLongDate(localDateTimeToUtc(date, 12 * 60, tz), tz);
}

/** "T5 26/11" — compact label for date pickers. */
export function formatLocalDateShort(date: LocalDate): string {
  const labels = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  const [, m, d] = date.split("-");
  return `${labels[weekdayOf(date)]} ${d}/${m}`;
}

export const WEEKDAY_NAMES = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
