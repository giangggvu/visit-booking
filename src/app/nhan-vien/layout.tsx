import { requireUser } from "@/lib/auth/dal";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  await requireUser("STAFF");
  return children;
}
