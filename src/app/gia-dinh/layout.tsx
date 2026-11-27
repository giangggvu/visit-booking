import { requireUser } from "@/lib/auth/dal";

export default async function FamilyLayout({ children }: { children: React.ReactNode }) {
  await requireUser("FAMILY");
  return children;
}
