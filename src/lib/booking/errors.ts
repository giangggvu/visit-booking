/**
 * Every rule violation has a stable code (for tests and logs) and a clear
 * Vietnamese message (for people).
 */
export const BOOKING_ERRORS = {
  SLOT_FULL: "Khung giờ này đã đủ người. Vui lòng chọn khung giờ khác.",
  INVALID_VISITOR_COUNT: "Số khách không hợp lệ cho một lượt đặt.",
  SLOT_IN_PAST: "Khung giờ này đã qua.",
  TOO_FAR_AHEAD: "Chỉ được đặt trước trong giới hạn số ngày của viện.",
  NOT_OPEN: "Viện không nhận khách vào khung giờ này.",
  CLOSED: "Viện tạm đóng cửa vào thời gian này.",
  LINK_NOT_APPROVED: "Bạn chưa được duyệt liên kết với người thân này.",
  RESIDENT_INACTIVE: "Người thân này hiện không nhận lịch thăm.",
  RESIDENT_ALREADY_BOOKED: "Người thân này đã có một lượt thăm trong khung giờ này.",
  BOOKING_NOT_FOUND: "Không tìm thấy lịch thăm.",
  NOT_CANCELLABLE: "Lịch thăm này không thể huỷ nữa.",
  CANCEL_TOO_LATE: "Đã quá hạn huỷ lịch (phải huỷ trước giờ thăm).",
  CHECKIN_NOT_ALLOWED: "Không thể check-in lịch này.",
  CHECKIN_WRONG_DAY: "Lịch thăm này không phải của hôm nay.",
  NO_SHOW_TOO_EARLY: "Chỉ đánh dấu không đến sau khi khung giờ đã kết thúc.",
  RESIDENT_NOT_FOUND: "Không tìm thấy người thân với họ tên và số phòng này. Vui lòng kiểm tra lại hoặc hỏi nhân viên.",
  LINK_PENDING: "Yêu cầu liên kết với người thân này đang chờ nhân viên duyệt.",
  LINK_ALREADY_APPROVED: "Bạn đã được liên kết với người thân này rồi.",
  LINK_NOT_FOUND: "Không tìm thấy yêu cầu liên kết.",
  INVALID_CLOSURE: "Thời gian đóng cửa không hợp lệ: giờ kết thúc phải sau giờ bắt đầu.",
} as const;

export type BookingErrorCode = keyof typeof BOOKING_ERRORS;

export class BookingError extends Error {
  readonly code: BookingErrorCode;

  constructor(code: BookingErrorCode, message?: string) {
    super(message ?? BOOKING_ERRORS[code]);
    this.name = "BookingError";
    this.code = code;
  }
}

export function isBookingError(error: unknown): error is BookingError {
  return error instanceof BookingError;
}
