"use server";
import { revalidatePath } from "next/cache";
import { requireActive } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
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
    // Chỉ nhận ảnh nằm trong thư mục của chính mình trên Storage
    const prefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${me.id}/`;
    if (!url.startsWith(prefix)) return { error: "Ảnh không hợp lệ" };
    const supabase = await createClient();
    must(await supabase.from("profiles").update({ avatar_url: url }).eq("id", me.id));
    revalidatePath("/", "layout");
  });
}

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireActive();
    if (!sub?.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) {
      return { error: "Đăng ký thông báo không hợp lệ" };
    }
    // endpoint là duy nhất cho mỗi trình duyệt. Nếu trước đó máy này đăng nhập tài khoản khác,
    // bản ghi cũ thuộc người kia (RLS không cho xoá) → dùng service role để chuyển sang người hiện tại.
    must(
      await createAdminClient()
        .from("push_subscriptions")
        .upsert(
          { user_id: me.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
          { onConflict: "endpoint" },
        ),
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

/** Tự bật / tắt "Ngừng hoạt động": vẫn dùng app nhưng không nhận nhắc nhở và thông báo chung */
export async function setDormant(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireActive();
    const dormant = fd.get("dormant") === "1";
    const supabase = await createClient();
    must(await supabase.from("profiles").update({ is_dormant: dormant }).eq("id", me.id));
    revalidatePath("/", "layout");
    return { ok: dormant ? "Đã chuyển sang ngừng hoạt động" : "Chào mừng bạn quay lại!" };
  });
}
