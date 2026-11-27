import { randomInt } from "node:crypto";

/** No 0/O, 1/I/L: codes are read aloud at the front desk. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;

export function generateBookingCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

/** Accepts "k7q m2p", "K7Q-M2P", … and returns "K7QM2P". */
export function normalizeBookingCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}
