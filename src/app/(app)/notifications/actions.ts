"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireActive, requireMod } from "@/lib/auth";
import { notify } from "@/lib/notify";
import { createClient } from "@/lib/supabase/server";
import { must, safe } from "@/lib/safe-action";
import type { ActionResult } from "@/lib/action-result";
import { CUSTOM_LINKS } from "./links";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function markAllRead(): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireActive();
    const supabase = await createClient();
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).is("read_at", null);
    revalidatePath("/", "layout");
  });
}

/** Admin / đội trưởng gửi thông báo tự soạn tới những người được chọn (lưu vào chuông + push điện thoại) */
export async function sendCustomNotification(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const title = String(fd.get("title") ?? "").trim();
    const body = String(fd.get("body") ?? "").trim();
    const link = String(fd.get("link") ?? "");
    // Chỉ nhận id dạng UUID (chặn chuỗi lạ chen vào bộ lọc truy vấn) và giới hạn số người nhận mỗi lần
    const ids = [...new Set(fd.getAll("member_ids").map(String).filter((id) => UUID.test(id)))];
    if (!title) return { error: "Nhập tiêu đề" };
    if (title.length > 80) return { error: "Tiêu đề tối đa 80 ký tự" };
    if (body.length > 500) return { error: "Nội dung tối đa 500 ký tự" };
    if (!Object.hasOwn(CUSTOM_LINKS, link)) return { error: "Trang mở không hợp lệ" };
    if (ids.length === 0) return { error: "Chọn ít nhất 1 người nhận" };
    if (ids.length > 200) return { error: "Tối đa 200 người nhận mỗi lần" };

    // Chỉ gửi cho thành viên đang hoạt động (kể cả người đang "ngừng hoạt động" – đã được chọn đích danh)
    const supabase = await createClient();
    const { data: rows } = must(await supabase.from("profiles").select("id").in("id", ids).eq("status", "active"));
    const targets = (rows ?? []).map((r) => r.id as string);
    if (targets.length === 0) return { error: "Không có người nhận hợp lệ" };

    // Thông báo thường như các thông báo khác của app: đúng tiêu đề + nội dung đã soạn
    after(() => notify(targets, { title, body: body || undefined, url: link || "/notifications" }));
    return { ok: `Đã gửi thông báo cho ${targets.length} người` };
  });
}
