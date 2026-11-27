"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({
  href,
  children,
  exact = false,
}: {
  href: string;
  children: React.ReactNode;
  exact?: boolean;
}) {
  const pathname = usePathname();
  const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-12 items-center rounded-lg px-4 text-lg font-semibold ${
        active ? "bg-brand text-white" : "text-brand-dark hover:bg-brand-soft"
      }`}
    >
      {children}
    </Link>
  );
}
