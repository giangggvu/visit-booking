"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { checkInByCode, createClosure, getFacility, markNoShow } from "@/lib/booking/service";
import { reviewLink } from "@/lib/links/service";
import { errorState, formValues, type ActionState } from "@/lib/action-state";
import { addLocalDays, formatTime, hhmmToMinutes, localDateTimeToUtc, WEEKDAY_NAMES } from "@/lib/time";
import {
  closureSchema,
  facilityRulesSchema,
  fieldErrorsOf,
  parseOpeningWindows,
  residentSchema,
} from "@/lib/validation";

/** For actions whose own form disappears after success: show the result at the top of the page instead. */
function redirectWithNotice(path: string, message: string): never {
  revalidatePath(path);
  redirect(`${path}?thong-bao=${encodeURIComponent(message)}`);
}

export async function checkInAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser("STAFF");
  const code = String(formData.get("code") ?? "").trim();
  if (!code) return { ok: false, message: "Vui lòng nhập mã lịch." };
  try {
    const b = await checkInByCode(prisma, code);
    revalidatePath("/nhan-vien");
    return {
      ok: true,
      message: `Đã check-in: ${b.user.fullName} (${b.visitorCount} khách) thăm ${b.resident.fullName}, phòng ${b.resident.room}, lúc ${formatTime(b.slot.startsAt, b.slot.facility.timezone)}.`,
    };
  } catch (error) {
    return errorState(error, { code });
  }
}

/** Check-in from a row of today's list; the row's buttons disappear afterwards. */
export async function rowCheckInAction(state: ActionState, formData: FormData): Promise<ActionState> {
  const result = await checkInAction(state, formData);
  if (result?.ok) redirectWithNotice("/nhan-vien", result.message!);
  return result;
}

export async function noShowAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser("STAFF");
  try {
    await markNoShow(prisma, String(formData.get("bookingId") ?? ""));
  } catch (error) {
    return errorState(error);
  }
  redirectWithNotice("/nhan-vien", "Đã đánh dấu khách không đến.");
}

export async function reviewLinkAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const staff = await requireUser("STAFF");
  const approve = formData.get("decision") === "approve";
  try {
    await reviewLink(prisma, { linkId: String(formData.get("linkId") ?? ""), staffId: staff.id, approve });
  } catch (error) {
    return errorState(error);
  }
  redirectWithNotice("/nhan-vien/lien-ket", approve ? "Đã duyệt liên kết." : "Đã từ chối liên kết.");
}

export async function createClosureAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser("STAFF");
  const values = formValues(formData, ["startDate", "endDate", "startTime", "endTime", "reason", "allDay"]);
  const parsed = closureSchema.safeParse({ ...values, allDay: values.allDay || undefined });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error), values };

  const facility = await getFacility(prisma);
  const v = parsed.data;
  const startsAt = v.allDay
    ? localDateTimeToUtc(v.startDate, 0, facility.timezone)
    : localDateTimeToUtc(v.startDate, hhmmToMinutes(v.startTime!)!, facility.timezone);
  const endsAt = v.allDay
    ? localDateTimeToUtc(addLocalDays(v.endDate, 1), 0, facility.timezone)
    : localDateTimeToUtc(v.endDate, hhmmToMinutes(v.endTime!)!, facility.timezone);

  try {
    const { cancelled } = await createClosure(prisma, { facilityId: facility.id, startsAt, endsAt, reason: v.reason });
    revalidatePath("/nhan-vien", "layout");
    return {
      ok: true,
      message:
        cancelled > 0
          ? `Đã thêm ngày đóng cửa và huỷ ${cancelled} lịch bị ảnh hưởng. Hãy báo cho các gia đình.`
          : "Đã thêm ngày đóng cửa.",
    };
  } catch (error) {
    return errorState(error, values);
  }
}

export async function deleteClosureAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser("STAFF");
  await prisma.closure.deleteMany({ where: { id: String(formData.get("closureId") ?? "") } });
  revalidatePath("/nhan-vien", "layout");
  redirectWithNotice("/nhan-vien/dong-cua", "Đã xoá ngày đóng cửa. Khách có thể đặt lại khung giờ này.");
}

export async function addResidentAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser("STAFF");
  const values = formValues(formData, ["fullName", "room"]);
  const parsed = residentSchema.safeParse(values);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error), values };
  const facility = await getFacility(prisma);
  await prisma.resident.create({ data: { facilityId: facility.id, ...parsed.data } });
  revalidatePath("/nhan-vien/cu-dan");
  return { ok: true, message: `Đã thêm cư dân ${parsed.data.fullName}.` };
}

export async function toggleResidentAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser("STAFF");
  const id = String(formData.get("residentId") ?? "");
  const resident = await prisma.resident.findUnique({ where: { id } });
  if (!resident) return { ok: false, message: "Không tìm thấy cư dân." };
  await prisma.resident.update({ where: { id }, data: { active: !resident.active } });
  revalidatePath("/nhan-vien/cu-dan");
  return {
    ok: true,
    message: resident.active
      ? `${resident.fullName} tạm ngừng nhận lịch thăm.`
      : `${resident.fullName} nhận lịch thăm trở lại.`,
  };
}

export async function updateRulesAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser("STAFF");
  const keys = ["slotMinutes", "slotCapacity", "maxVisitorsPerBooking", "bookingWindowDays", "cancelCutoffHours"];
  const values = formValues(formData, keys);
  const parsed = facilityRulesSchema.safeParse({
    ...values,
    cancelCutoffMinutes: values.cancelCutoffHours === "" ? NaN : Number(values.cancelCutoffHours) * 60,
  });
  if (!parsed.success) {
    const fe = fieldErrorsOf(parsed.error);
    return { ok: false, fieldErrors: { ...fe, cancelCutoffHours: fe.cancelCutoffMinutes }, values };
  }
  const facility = await getFacility(prisma);
  await prisma.facility.update({ where: { id: facility.id }, data: parsed.data });
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: "Đã lưu luật đặt lịch. Lịch đã đặt trước đó vẫn giữ nguyên.",
    values,
  };
}

export async function updateOpeningHoursAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser("STAFF");
  const values = formValues(
    formData,
    WEEKDAY_NAMES.map((_, i) => `day${i}`),
  );
  const rows: { weekday: number; startMinute: number; endMinute: number }[] = [];
  const fieldErrors: Record<string, string[]> = {};
  WEEKDAY_NAMES.forEach((_, weekday) => {
    const result = parseOpeningWindows(values[`day${weekday}`]);
    if (!result.ok) fieldErrors[`day${weekday}`] = [result.error];
    else rows.push(...result.windows.map((w) => ({ weekday, ...w })));
  });
  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors, values };

  const facility = await getFacility(prisma);
  await prisma.$transaction([
    prisma.openingHours.deleteMany({ where: { facilityId: facility.id } }),
    prisma.openingHours.createMany({ data: rows.map((r) => ({ ...r, facilityId: facility.id })) }),
  ]);
  revalidatePath("/", "layout");
  return { ok: true, message: "Đã lưu giờ thăm.", values };
}
