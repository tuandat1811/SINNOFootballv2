import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { LoginForm } from "../auth-forms";

export const metadata: Metadata = { title: "Đăng nhập" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  return (
    <Card className="p-5">
      <LoginForm next={typeof next === "string" ? next : undefined} />
    </Card>
  );
}
