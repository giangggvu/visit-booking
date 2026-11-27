import type { Metadata, Viewport } from "next";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Hẹn Thăm", template: "%s · Hẹn Thăm" },
  description: "Đặt lịch thăm người thân ở viện dưỡng lão — đơn giản, rõ ràng, không lo quá đông.",
};

export const viewport: Viewport = {
  themeColor: "#0b5e4f",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body className="min-h-screen antialiased">
        <a href="#noi-dung" className="skip-link">
          Bỏ qua, đến nội dung chính
        </a>
        <SiteHeader />
        <main id="noi-dung" tabIndex={-1} className="mx-auto max-w-5xl px-4 py-8 outline-none">
          {children}
        </main>
        <footer className="mx-auto max-w-5xl px-4 pb-10 pt-4 text-base text-muted">
          Hẹn Thăm · Dự án minh hoạ. Không lưu thông tin sức khoẻ của cư dân.
        </footer>
      </body>
    </html>
  );
}
