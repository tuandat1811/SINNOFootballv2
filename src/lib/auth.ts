import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PROFILE_COLUMNS, type Profile } from "@/lib/types";

/** Profile của người đang đăng nhập (null nếu chưa đăng nhập). Cache theo request. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  // getClaims kiểm tra chữ ký JWT ngay trên server (khoá ES256 đã cache), không phải gọi lên Supabase Auth
  // mỗi lần như getUser → bớt 1 lượt mạng cho mỗi trang / mỗi thao tác.
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return null;
  const { data } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).single();
  return (data as Profile) ?? null;
});

export async function requireActive(): Promise<Profile> {
  const me = await getCurrentProfile();
  // Chưa đăng nhập thì proxy đã chặn từ trước, nên tới đây mà không có profile = phiên "mồ côi"
  if (!me) redirect("/auth/signout");
  if (me.status !== "active") redirect("/pending");
  return me;
}

export const isMod = (p: Profile) => p.role === "admin" || p.role === "captain";
export const isAdmin = (p: Profile) => p.role === "admin";

export async function requireMod(): Promise<Profile> {
  const me = await requireActive();
  if (!isMod(me)) throw new Error("Bạn không có quyền thực hiện thao tác này");
  return me;
}

export async function requireAdmin(): Promise<Profile> {
  const me = await requireActive();
  if (!isAdmin(me)) throw new Error("Chỉ admin mới thực hiện được thao tác này");
  return me;
}
