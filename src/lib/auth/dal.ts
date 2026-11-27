import "server-only";
import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { getSessionUser, type SessionUser } from "./session";

export function homeFor(role: Role): string {
  return role === "STAFF" ? "/nhan-vien" : "/gia-dinh";
}

/**
 * Data Access Layer guard. Every page and every Server Action that needs a
 * signed-in user goes through here, so authorisation is checked next to the data.
 */
export async function requireUser(role?: Role): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/dang-nhap");
  if (role && user.role !== role) redirect(homeFor(user.role));
  return user;
}
