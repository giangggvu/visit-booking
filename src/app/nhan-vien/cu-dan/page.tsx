import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/dal";
import { toggleResidentAction } from "@/app/actions/staff";
import { InlineActionForm } from "@/components/action-form";
import { Badge, Card, PageHeader } from "@/components/ui";
import { ResidentForm } from "./resident-form";

export const metadata: Metadata = { title: "Cư dân" };

export default async function ResidentsPage() {
  await requireUser("STAFF");
  const residents = await prisma.resident.findMany({
    orderBy: [{ active: "desc" }, { room: "asc" }],
    include: { _count: { select: { links: { where: { status: "APPROVED" } } } } },
  });

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Cư dân">Chỉ lưu họ tên và số phòng. Không lưu thông tin sức khoẻ.</PageHeader>

      <div
        className="overflow-x-auto rounded-2xl border border-line/40 bg-paper"
        tabIndex={0}
        role="region"
        aria-label="Danh sách cư dân"
      >
        <table className="w-full min-w-[560px] border-collapse text-left text-lg">
          <caption className="sr-only">Danh sách {residents.length} cư dân</caption>
          <thead>
            <tr className="border-b-2 border-line/50">
              <th scope="col" className="px-4 py-3">
                Họ tên
              </th>
              <th scope="col" className="px-4 py-3">
                Phòng
              </th>
              <th scope="col" className="px-4 py-3">
                Người nhà
              </th>
              <th scope="col" className="px-4 py-3">
                Trạng thái
              </th>
              <th scope="col" className="px-4 py-3">
                <span className="sr-only">Thao tác</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {residents.map((r) => (
              <tr key={r.id} className="border-b border-line/20 align-top">
                <th scope="row" className="px-4 py-3 font-semibold">
                  {r.fullName}
                </th>
                <td className="px-4 py-3">{r.room}</td>
                <td className="px-4 py-3">{r._count.links}</td>
                <td className="px-4 py-3">
                  <Badge tone={r.active ? "success" : "neutral"}>{r.active ? "Nhận lịch" : "Tạm ngừng"}</Badge>
                </td>
                <td className="px-4 py-3">
                  <InlineActionForm
                    action={toggleResidentAction}
                    fields={{ residentId: r.id }}
                    label={r.active ? `Tạm ngừng ${r.fullName}` : `Mở lại ${r.fullName}`}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Card aria-labelledby="them-cu-dan">
        <h2 id="them-cu-dan" className="mb-4 text-2xl font-bold">
          Thêm cư dân
        </h2>
        <ResidentForm />
      </Card>
    </div>
  );
}
