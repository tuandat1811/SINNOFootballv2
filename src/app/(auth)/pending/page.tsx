import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alert, Button, Card } from "@/components/ui";
import { getCurrentProfile } from "@/lib/auth";
import { logout } from "../actions";

export const metadata: Metadata = { title: "Chờ duyệt" };

export default async function PendingPage() {
  const me = await getCurrentProfile();
  if (!me) redirect("/auth/signout");
  if (me.status === "active") redirect("/");

  return (
    <Card className="space-y-4 p-5 text-center">
      <p className="text-lg font-semibold">Xin chào {me.full_name}!</p>
      {me.status === "pending" && (
        <Alert tone="yellow">Tài khoản của bạn đang chờ admin duyệt. Bạn sẽ dùng được ngay khi được duyệt.</Alert>
      )}
      {me.status === "rejected" && <Alert>Yêu cầu tham gia của bạn đã bị từ chối. Hãy liên hệ admin CLB.</Alert>}
      {me.status === "inactive" && <Alert>Tài khoản của bạn đang bị tạm khoá. Hãy liên hệ admin CLB.</Alert>}
      <div className="flex gap-2">
        <a href="/pending" className="flex-1">
          <Button variant="secondary" className="w-full" type="button">Kiểm tra lại</Button>
        </a>
        <form action={logout} className="flex-1">
          <Button variant="ghost" className="w-full">Đăng xuất</Button>
        </form>
      </div>
    </Card>
  );
}
