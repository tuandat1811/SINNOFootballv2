import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { ForgotForm } from "../auth-forms";

export const metadata: Metadata = { title: "Quên mật khẩu" };

export default function ForgotPage() {
  return (
    <Card className="p-5">
      <ForgotForm />
    </Card>
  );
}
