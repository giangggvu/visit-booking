"use client";

import { Button, PageHeader } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div>
      <PageHeader title="Có lỗi xảy ra">Xin lỗi, hệ thống đang gặp trục trặc. Bạn thử lại sau ít phút nhé.</PageHeader>
      <Button onClick={reset}>Thử lại</Button>
    </div>
  );
}
