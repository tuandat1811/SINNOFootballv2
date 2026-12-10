"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { notify } from "@/lib/notify";
import { must, safe } from "@/lib/safe-action";
import type { ActionResult } from "@/lib/action-result";
import { DEFAULT_SKILL, POSITIONS } from "@/lib/types";

export async function reviewMember(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireAdmin();
    const id = String(fd.get("id"));
    const decision = String(fd.get("decision"));
    const supabase = await createClient();
    const status = decision === "approve" ? "active" : "rejected";
    const update: Record<string, unknown> = { status };
    if (decision === "approve") {
      update.is_core = fd.get("is_core") === "on";
      const skill = Math.round(Number(fd.get("skill") || DEFAULT_SKILL));
      update.skill = Number.isFinite(skill) ? Math.max(1, Math.min(5, skill)) : DEFAULT_SKILL;
    }
    must(await supabase.from("profiles").update(update).eq("id", id));
    if (status === "active") {
      after(() => notify([id], { title: "Chào mừng đến SINNOFootball!", body: "Tài khoản của bạn đã được duyệt.", url: "/" }));
    }
    revalidatePath("/admin");
    revalidatePath("/members");
  });
}

export async function updateMember(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireAdmin();
    const id = String(fd.get("id"));
    const role = String(fd.get("role"));
    // "dormant" (Ngừng hoạt động) = vẫn hoạt động (status active) nhưng không nhận nhắc nhở / thông báo chung
    const picked = String(fd.get("status"));
    const is_dormant = picked === "dormant";
    const status = is_dormant ? "active" : picked;
    const skill = Number(fd.get("skill"));
    if (!Number.isInteger(skill) || skill < 1 || skill > 5) return { error: "Chọn trình độ từ 1 đến 5 sao" };
    if (id === me.id && (role !== "admin" || status !== "active")) {
      return { error: "Bạn không thể tự hạ quyền hoặc khoá chính mình" };
    }
    const supabase = await createClient();
    // Vị trí phụ: chỉ nhận GK/DF/MF/FW, bỏ trùng và bỏ vị trí chính của người đó
    const { data: cur } = await supabase.from("profiles").select("position").eq("id", id).maybeSingle();
    const valid = POSITIONS.map((p) => p.value as string);
    const secondary = valid.filter((p) => fd.getAll("secondary_positions").includes(p) && p !== cur?.position);
    must(
      await supabase
        .from("profiles")
        .update({
          role,
          status,
          skill,
          secondary_positions: secondary,
          is_core: fd.get("is_core") === "on",
          is_dormant,
        })
        .eq("id", id),
    );
    revalidatePath("/", "layout");
    return { ok: "Đã cập nhật" };
  });
}

export async function updateSettings(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireAdmin();
    const supabase = await createClient();
    must(
      await supabase
        .from("settings")
        .update({
          monthly_fee: Math.max(0, Number(fd.get("monthly_fee") || 0)),
          bank_bin: String(fd.get("bank_bin") ?? "") || null,
          bank_account: String(fd.get("bank_account") ?? "").replace(/\s/g, "") || null,
          account_name: String(fd.get("account_name") ?? "").trim().toUpperCase() || null,
          qr_image_url: String(fd.get("qr_image_url") ?? "") || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1),
    );
    revalidatePath("/", "layout");
    return { ok: "Đã lưu cài đặt" };
  });
}
