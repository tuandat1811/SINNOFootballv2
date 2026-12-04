import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { ResetForm } from "../auth-forms";

export const metadata: Metadata = { title: "Đặt lại mật khẩu" };

export default function ResetPage() {
  return (
    <Card className="p-5">
      <ResetForm />
    </Card>
  );
}
