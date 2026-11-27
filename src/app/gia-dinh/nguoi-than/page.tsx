import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { Alert, Badge, Card, PageHeader } from "@/components/ui";
import { LinkRequestForm } from "./link-form";

export const metadata: Metadata = { title: "Người thân" };

const statusText = {
  PENDING: { label: "Chờ duyệt", tone: "warn" },
  APPROVED: { label: "Đã duyệt", tone: "success" },
  REJECTED: { label: "Bị từ chối", tone: "danger" },
} as const;

export default async function RelativesPage({ searchParams }: { searchParams: Promise<{ moi?: string }> }) {
  const user = await requireUser("FAMILY");
  const { moi } = await searchParams;
  const links = await prisma.familyLink.findMany({
    where: { userId: user.id },
    include: { resident: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Người thân">Những người thân bạn được phép đặt lịch thăm.</PageHeader>

      {moi && (
        <Alert tone="success" role="status">
          Tạo tài khoản thành công. Bước tiếp theo: gửi yêu cầu liên kết với người thân của bạn.
        </Alert>
      )}

      {links.length > 0 && (
        <ul className="flex flex-col gap-3">
          {links.map((l) => (
            <li key={l.id}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xl font-bold">{l.resident.fullName}</p>
                  <p className="text-lg text-muted">
                    Phòng {l.resident.room} · bạn là {l.relationship.toLowerCase()}
                  </p>
                </div>
                <Badge tone={statusText[l.status].tone}>{statusText[l.status].label}</Badge>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Card aria-labelledby="gui-yeu-cau">
        <h2 id="gui-yeu-cau" className="mb-1 text-2xl font-bold">
          Gửi yêu cầu liên kết
        </h2>
        <p className="mb-5 text-lg text-muted">
          Nhập đúng họ tên và số phòng của người thân. Nhân viên sẽ kiểm tra rồi duyệt.
        </p>
        <LinkRequestForm />
      </Card>
    </div>
  );
}
