import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { reviewLinkAction } from "@/app/actions/staff";
import { formatLongDate } from "@/lib/time";
import { InlineActionForm } from "@/components/action-form";
import { Badge, Card, PageHeader } from "@/components/ui";
import { Notice } from "@/components/notice";

export const metadata: Metadata = { title: "Duyệt liên kết" };

export default async function LinksPage({ searchParams }: { searchParams: Promise<{ "thong-bao"?: string }> }) {
  await requireUser("STAFF");
  const notice = (await searchParams)["thong-bao"];
  const [pending, recent] = await Promise.all([
    prisma.familyLink.findMany({
      where: { status: "PENDING" },
      include: { user: true, resident: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.familyLink.findMany({
      where: { status: { not: "PENDING" } },
      include: { user: true, resident: true, reviewedBy: true },
      orderBy: { reviewedAt: "desc" },
      take: 15,
    }),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Duyệt liên kết">
        Xác nhận người nhà trước khi họ được đặt lịch. Hãy gọi điện kiểm tra nếu chưa chắc.
      </PageHeader>
      <Notice message={notice} />

      <section aria-labelledby="cho-duyet">
        <h2 id="cho-duyet" className="mb-4 text-2xl font-bold">
          Đang chờ ({pending.length})
        </h2>
        {pending.length === 0 ? (
          <p className="text-lg text-muted">Không có yêu cầu nào đang chờ.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {pending.map((l) => (
              <li key={l.id}>
                <Card className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div className="text-lg">
                    <p className="text-xl font-bold">{l.user.fullName}</p>
                    <p>
                      {l.user.email}
                      {l.user.phone && ` · ${l.user.phone}`}
                    </p>
                    <p>
                      Xin liên kết với <strong>{l.resident.fullName}</strong> (phòng {l.resident.room}), là{" "}
                      {l.relationship.toLowerCase()}
                    </p>
                    <p className="text-muted">Gửi ngày {formatLongDate(l.createdAt).toLowerCase()}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <InlineActionForm
                      action={reviewLinkAction}
                      fields={{ linkId: l.id, decision: "approve" }}
                      label={`Duyệt ${l.user.fullName}`}
                      variant="primary"
                    />
                    <InlineActionForm
                      action={reviewLinkAction}
                      fields={{ linkId: l.id, decision: "reject" }}
                      label="Từ chối"
                      variant="danger"
                    />
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {recent.length > 0 && (
        <section aria-labelledby="da-xu-ly">
          <h2 id="da-xu-ly" className="mb-4 text-2xl font-bold">
            Đã xử lý gần đây
          </h2>
          <ul className="divide-y divide-line/30 rounded-2xl border border-line/40 bg-paper">
            {recent.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-lg">
                <span>
                  {l.user.fullName} → {l.resident.fullName} ({l.relationship.toLowerCase()})
                  {l.reviewedBy && <span className="text-muted"> · bởi {l.reviewedBy.fullName}</span>}
                </span>
                <Badge tone={l.status === "APPROVED" ? "success" : "danger"}>
                  {l.status === "APPROVED" ? "Đã duyệt" : "Từ chối"}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
