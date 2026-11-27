"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { cancelBooking, createBooking, getFacility } from "@/lib/booking/service";
import { requestLink } from "@/lib/links/service";
import { errorState, formValues, type ActionState } from "@/lib/action-state";
import { hhmmToMinutes, localDateTimeToUtc } from "@/lib/time";
import { bookingSchema, fieldErrorsOf, linkRequestSchema } from "@/lib/validation";

export async function requestLinkAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser("FAMILY");
  const values = formValues(formData, ["residentName", "room", "relationship"]);
  const parsed = linkRequestSchema.safeParse(values);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error), values };

  try {
    await requestLink(prisma, { userId: user.id, ...parsed.data });
  } catch (error) {
    return errorState(error, values);
  }
  revalidatePath("/gia-dinh/nguoi-than");
  return { ok: true, message: "Đã gửi yêu cầu. Nhân viên sẽ duyệt trong thời gian sớm nhất." };
}

export async function createBookingAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser("FAMILY");
  const parsed = bookingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: "Thông tin đặt lịch không hợp lệ. Vui lòng chọn lại." };

  const { residentId, date, time, visitorCount } = parsed.data;
  const facility = await getFacility(prisma);
  const startsAt = localDateTimeToUtc(date, hhmmToMinutes(time)!, facility.timezone);

  let bookingId: string;
  try {
    const booking = await createBooking(prisma, { userId: user.id, residentId, startsAt, visitorCount });
    bookingId = booking.id;
  } catch (error) {
    return errorState(error);
  }
  revalidatePath("/gia-dinh");
  redirect(`/gia-dinh/lich/${bookingId}?moi=1`);
}

export async function cancelBookingAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser("FAMILY");
  const bookingId = String(formData.get("bookingId") ?? "");
  try {
    await cancelBooking(prisma, { bookingId, userId: user.id });
  } catch (error) {
    return errorState(error);
  }
  revalidatePath("/gia-dinh");
  // The cancel form disappears once the booking is cancelled, so the result is shown by the page.
  redirect(
    `/gia-dinh/lich/${bookingId}?thong-bao=${encodeURIComponent("Đã huỷ lịch thăm. Chỗ đã được trả lại cho người khác.")}`,
  );
}
