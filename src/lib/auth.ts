import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

/** Profile của người đang đăng nhập (null nếu chưa đăng nhập). Cache theo request. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase.from("profiles").select("*").eq("id", auth.user.id).single();
  return (data as Profile) ?? null;
});

export async function requireActive(): Promise<Profile> {
  const me = await getCurrentProfile();
  if (!me) redirect("/login");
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
