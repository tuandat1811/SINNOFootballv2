import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { RegisterForm } from "../auth-forms";

export const metadata: Metadata = { title: "Đăng ký" };

export default function RegisterPage() {
  return (
    <Card className="p-5">
      <p className="mb-4 text-sm text-muted">Sau khi đăng ký, admin CLB sẽ duyệt tài khoản của bạn.</p>
      <RegisterForm />
    </Card>
  );
}
