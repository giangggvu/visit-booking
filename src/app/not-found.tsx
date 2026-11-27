import { LinkButton, PageHeader } from "@/components/ui";

export default function NotFound() {
  return (
    <div>
      <PageHeader title="Không tìm thấy trang">Trang bạn tìm không có hoặc bạn không có quyền xem.</PageHeader>
      <LinkButton href="/">Về trang chủ</LinkButton>
    </div>
  );
}
