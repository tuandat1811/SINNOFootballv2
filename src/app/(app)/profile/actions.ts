"use server";
import { revalidatePath } from "next/cache";
import { requireActive } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { must, safe } from "@/lib/safe-action";
import type { ActionResult } from "@/lib/action-result";

export async function updateProfile(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireActive();
    const full_name = String(fd.get("full_name") ?? "").trim();
    if (full_name.length < 2) return { error: "Vui lòng nhập họ tên" };
    const shirt = String(fd.get("shirt_number") ?? "").trim();
    const position = String(fd.get("position") ?? "");
    const supabase = await createClient();
    must(
      await supabase
        .from("profiles")
        .update({
          full_name,
          nickname: String(fd.get("nickname") ?? "").trim() || null,
          phone: String(fd.get("phone") ?? "").trim() || null,
          position: position || null,
          shirt_number: shirt === "" ? null : Math.max(0, Math.min(99, Number(shirt))),
        })
        .eq("id", me.id),
    );
    revalidatePath("/", "layout");
    return { ok: "Đã lưu thông tin" };
  });
}

export async function setAvatar(url: string): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireActive();
    const supabase = await createClient();
    must(await supabase.from("profiles").update({ avatar_url: url }).eq("id", me.id));
    revalidatePath("/", "layout");
  });
}

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireActive();
    const supabase = await createClient();
    // endpoint là unique – xoá bản cũ (có thể của tài khoản khác trên cùng máy) rồi thêm lại
    await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    must(
      await supabase.from("push_subscriptions").insert({
        user_id: me.id,
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
      }),
    );
  });
}

export async function removePushSubscription(endpoint: string): Promise<ActionResult> {
  return safe(async () => {
    await requireActive();
    const supabase = await createClient();
    await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  });
}
