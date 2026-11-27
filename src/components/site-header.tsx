import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { getSessionUser } from "@/lib/auth/session";
import { NavLink } from "./nav-link";

const familyNav = [
  { href: "/gia-dinh", label: "Lịch của tôi", exact: true },
  { href: "/gia-dinh/dat-lich", label: "Đặt lịch thăm" },
  { href: "/gia-dinh/nguoi-than", label: "Người thân" },
];

const staffNav = [
  { href: "/nhan-vien", label: "Hôm nay", exact: true },
  { href: "/nhan-vien/lich-tuan", label: "Lịch tuần" },
  { href: "/nhan-vien/lien-ket", label: "Duyệt liên kết" },
  { href: "/nhan-vien/cu-dan", label: "Cư dân" },
  { href: "/nhan-vien/dong-cua", label: "Ngày đóng cửa" },
  { href: "/nhan-vien/cai-dat", label: "Giờ thăm" },
];

export async function SiteHeader() {
  const user = await getSessionUser();
  const nav = user?.role === "STAFF" ? staffNav : user ? familyNav : [];

  return (
    <header className="border-b border-line/30 bg-paper">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-3 rounded-lg text-2xl font-bold text-brand-dark">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white"
          >
            ♥
          </span>
          Hẹn Thăm
        </Link>
        {user ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-lg text-muted">
              <span className="sr-only">Đang đăng nhập: </span>
              {user.fullName}
              {user.role === "STAFF" && " · Nhân viên"}
            </span>
            <form action={logout}>
              <button
                type="submit"
                className="min-h-12 rounded-lg border-2 border-line px-4 text-lg font-semibold text-ink hover:bg-canvas"
              >
                Đăng xuất
              </button>
            </form>
          </div>
        ) : (
          <nav aria-label="Tài khoản" className="flex gap-2">
            <NavLink href="/dang-nhap">Đăng nhập</NavLink>
            <NavLink href="/dang-ky">Đăng ký</NavLink>
          </nav>
        )}
      </div>
      {nav.length > 0 && (
        <nav aria-label="Điều hướng chính" className="border-t border-line/20">
          <ul className="mx-auto flex max-w-5xl flex-wrap gap-1 px-4 py-2">
            {nav.map((item) => (
              <li key={item.href}>
                <NavLink href={item.href} exact={item.exact}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
