import { redirect } from "next/navigation";

/** Trang cũ: phần quản lý đã gộp vào trang thành viên */
export default async function AdminMemberPage({ params }: PageProps<"/admin/members/[id]">) {
  const { id } = await params;
  redirect(`/members/${id}#quan-ly`);
}
