"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { after } from "next/server";
import { notify } from "@/lib/notify";
import { safeNextPath } from "@/lib/safe-next";

export type FormState = { error?: string; message?: string } | undefined;

const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(fd.get("email") ?? "").trim(),
    password: String(fd.get("password") ?? ""),
  });
  if (error) {
    if (error.message.includes("Email not confirmed"))
      return { error: "Email chưa được xác nhận. Vui lòng kiểm tra hộp thư." };
    return { error: "Email hoặc mật khẩu không đúng." };
  }
  redirect(safeNextPath(fd.get("next")));
}

export async function register(_: FormState, fd: FormData): Promise<FormState> {
  const full_name = String(fd.get("full_name") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim();
  const phone = String(fd.get("phone") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  if (full_name.length < 2) return { error: "Vui lòng nhập họ tên." };
  if (password.length < 6) return { error: "Mật khẩu tối thiểu 6 ký tự." };
  if (password !== fd.get("password2")) return { error: "Mật khẩu nhập lại không khớp." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name, phone },
      emailRedirectTo: `${siteUrl()}/auth/confirm?next=/pending`,
    },
  });
  if (error) {
    if (error.message.toLowerCase().includes("already")) return { error: "Email này đã được đăng ký." };
    return { error: error.message };
  }
  // Khi bật "Confirm email", Supabase không báo lỗi với email đã tồn tại mà trả về user giả không có identity
  if (data.user && data.user.identities?.length === 0) return { error: "Email này đã được đăng ký." };

  after(() => notify("admins", {
    title: "Có thành viên mới đăng ký",
    body: `${full_name} đang chờ duyệt.`,
    url: "/admin",
  }));

  if (data.session) redirect("/pending");
  return { message: "Đăng ký thành công! Hãy mở email để xác nhận tài khoản, sau đó chờ admin duyệt." };
}

export async function forgotPassword(_: FormState, fd: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(String(fd.get("email") ?? "").trim(), {
    redirectTo: `${siteUrl()}/auth/confirm?next=/reset-password`,
  });
  if (error) return { error: error.message };
  return { message: "Nếu email tồn tại, bạn sẽ nhận được link đặt lại mật khẩu." };
}

export async function resetPassword(_: FormState, fd: FormData): Promise<FormState> {
  const password = String(fd.get("password") ?? "");
  if (password.length < 6) return { error: "Mật khẩu tối thiểu 6 ký tự." };
  if (password !== fd.get("password2")) return { error: "Mật khẩu nhập lại không khớp." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  redirect("/");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
