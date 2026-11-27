import { z } from "zod";
import { hhmmToMinutes, isLocalDate } from "@/lib/time";

const trimmed = (max: number) => z.string().trim().max(max);

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email không hợp lệ."),
  password: z.string().min(1, "Vui lòng nhập mật khẩu."),
});

export const registerSchema = z
  .object({
    fullName: trimmed(100).min(2, "Vui lòng nhập họ tên."),
    email: z.string().trim().toLowerCase().email("Email không hợp lệ."),
    phone: z
      .string()
      .trim()
      .regex(/^(\+?84|0)\d{9,10}$/, "Số điện thoại không hợp lệ.")
      .or(z.literal("")),
    password: z.string().min(8, "Mật khẩu cần ít nhất 8 ký tự.").max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Hai mật khẩu không khớp." });

export const linkRequestSchema = z.object({
  residentName: trimmed(100).min(2, "Vui lòng nhập họ tên người thân."),
  room: trimmed(20).min(1, "Vui lòng nhập số phòng."),
  relationship: trimmed(50).min(1, "Vui lòng cho biết bạn là gì của người thân."),
});

export const localDateSchema = z.string().refine(isLocalDate, "Ngày không hợp lệ.");
export const hhmmSchema = z.string().refine((v) => hhmmToMinutes(v) !== null, "Giờ không hợp lệ (ví dụ 14:30).");

export const bookingSchema = z.object({
  residentId: z.string().min(1),
  date: localDateSchema,
  time: hhmmSchema,
  visitorCount: z.coerce.number().int(),
});

export const closureSchema = z
  .object({
    startDate: localDateSchema,
    endDate: localDateSchema,
    allDay: z.literal("on").optional(),
    startTime: z.string().optional(),
    endTime: z.string().optional(),
    reason: trimmed(200).min(2, "Vui lòng nhập lý do."),
  })
  .superRefine((v, ctx) => {
    if (v.allDay) return;
    if (!v.startTime || hhmmToMinutes(v.startTime) === null)
      ctx.addIssue({ code: "custom", path: ["startTime"], message: "Giờ bắt đầu không hợp lệ." });
    if (!v.endTime || hhmmToMinutes(v.endTime) === null)
      ctx.addIssue({ code: "custom", path: ["endTime"], message: "Giờ kết thúc không hợp lệ." });
  });

export const residentSchema = z.object({
  fullName: trimmed(100).min(2, "Vui lòng nhập họ tên."),
  room: trimmed(20).min(1, "Vui lòng nhập số phòng."),
});

const int = (min: number, max: number, label: string) =>
  z.coerce
    .number({ message: `${label} phải là số.` })
    .int(`${label} phải là số nguyên.`)
    .min(min, `${label} tối thiểu ${min}.`)
    .max(max, `${label} tối đa ${max}.`);

export const facilityRulesSchema = z
  .object({
    slotMinutes: int(10, 240, "Độ dài khung giờ"),
    slotCapacity: int(1, 100, "Sức chứa"),
    maxVisitorsPerBooking: int(1, 20, "Số khách mỗi lượt"),
    bookingWindowDays: int(1, 90, "Số ngày đặt trước"),
    cancelCutoffMinutes: int(0, 7 * 24 * 60, "Hạn huỷ"),
  })
  .refine((v) => v.maxVisitorsPerBooking <= v.slotCapacity, {
    path: ["maxVisitorsPerBooking"],
    message: "Số khách mỗi lượt không được lớn hơn sức chứa.",
  });

/**
 * Parses one weekday's opening hours, e.g. "09:00-11:00, 14:30-17:00".
 * Empty means closed that day. Returns windows in minutes or an error message.
 */
export function parseOpeningWindows(
  input: string,
): { ok: true; windows: { startMinute: number; endMinute: number }[] } | { ok: false; error: string } {
  const text = input.trim();
  if (text === "") return { ok: true, windows: [] };
  const windows: { startMinute: number; endMinute: number }[] = [];
  for (const part of text.split(/[,;]/)) {
    const [a, b, ...rest] = part.split(/[-–—]/).map((s) => s.trim());
    const start = a ? hhmmToMinutes(a) : null;
    const end = b ? hhmmToMinutes(b) : null;
    if (rest.length > 0 || start === null || end === null) {
      return { ok: false, error: `Không hiểu "${part.trim()}". Viết theo dạng 09:00-11:00.` };
    }
    if (end <= start) return { ok: false, error: `Giờ kết thúc phải sau giờ bắt đầu ("${part.trim()}").` };
    windows.push({ startMinute: start, endMinute: end });
  }
  windows.sort((x, y) => x.startMinute - y.startMinute);
  for (let i = 1; i < windows.length; i++) {
    if (windows[i].startMinute < windows[i - 1].endMinute)
      return { ok: false, error: "Các khung giờ bị chồng lên nhau." };
  }
  return { ok: true, windows };
}

export type FieldErrors = Record<string, string[] | undefined>;

export function fieldErrorsOf(error: z.ZodError): FieldErrors {
  return z.flattenError(error).fieldErrors as FieldErrors;
}
