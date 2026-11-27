import { describe, expect, it } from "vitest";
import { buildVisitIcs } from "@/lib/ics";
import { normalizeBookingCode, generateBookingCode } from "@/lib/booking/code";
import { parseOpeningWindows, registerSchema } from "@/lib/validation";

describe(".ics file", () => {
  const ics = buildVisitIcs({
    uid: "abc@hen-tham",
    start: new Date("2026-11-24T02:00:00Z"),
    end: new Date("2026-11-24T02:30:00Z"),
    summary: "Thăm Nguyễn Thị Hồng (2 khách)",
    location: "Viện An Khang, 12 Hoà Bình; Đà Nẵng",
    description: "Mã lịch: K7QM2P",
    now: new Date("2026-11-20T00:00:00Z"),
  });

  it("uses UTC times and CRLF line endings", () => {
    expect(ics).toContain("DTSTART:20261124T020000Z\r\n");
    expect(ics).toContain("DTEND:20261124T023000Z\r\n");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("escapes commas and semicolons", () => {
    expect(ics).toContain("LOCATION:Viện An Khang\\, 12 Hoà Bình\\; Đà Nẵng");
  });
  it("reminds one hour before", () => {
    expect(ics).toContain("TRIGGER:-PT1H");
  });
  it("folds long lines at 75 bytes", () => {
    const long = buildVisitIcs({
      uid: "x",
      start: new Date(),
      end: new Date(),
      summary: "Thăm ".repeat(40),
      location: "",
      description: "",
    });
    for (const line of long.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});

describe("booking codes", () => {
  it("are 6 unambiguous characters", () => {
    for (let i = 0; i < 200; i++) expect(generateBookingCode()).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
  });
  it("accept spaces, dashes and lower case at the desk", () => {
    expect(normalizeBookingCode(" k7q-m2p ")).toBe("K7QM2P");
  });
});

describe("opening hours input", () => {
  it("parses several windows and sorts them", () => {
    expect(parseOpeningWindows("14:30-17:00, 09:00–11:00")).toEqual({
      ok: true,
      windows: [
        { startMinute: 540, endMinute: 660 },
        { startMinute: 870, endMinute: 1020 },
      ],
    });
  });
  it("treats an empty day as closed", () => {
    expect(parseOpeningWindows("  ")).toEqual({ ok: true, windows: [] });
  });
  it.each(["9-11", "11:00-09:00", "09:00-11:00, 10:30-12:00", "25:00-26:00"])("rejects %s", (input) => {
    expect(parseOpeningWindows(input).ok).toBe(false);
  });
});

describe("registration", () => {
  const base = { fullName: "Lan", email: "LAN@Example.com ", phone: "", password: "12345678", confirm: "12345678" };
  it("normalises the email", () => {
    expect(registerSchema.parse(base).email).toBe("lan@example.com");
  });
  it("requires matching passwords of 8+ characters", () => {
    expect(registerSchema.safeParse({ ...base, confirm: "x" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: "short", confirm: "short" }).success).toBe(false);
  });
  it("accepts Vietnamese phone numbers", () => {
    expect(registerSchema.safeParse({ ...base, phone: "0905123456" }).success).toBe(true);
    expect(registerSchema.safeParse({ ...base, phone: "+84905123456" }).success).toBe(true);
    expect(registerSchema.safeParse({ ...base, phone: "12345" }).success).toBe(false);
  });
});
