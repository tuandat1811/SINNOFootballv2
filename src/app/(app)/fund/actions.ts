"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireActive, requireAdmin, requireMod } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { notify } from "@/lib/notify";
import { must, safe } from "@/lib/safe-action";
import { formatDateTime, formatVND, vnLocalToISO } from "@/lib/format";
import type { ActionResult } from "@/lib/action-result";
import type { Due } from "@/lib/types";

const refresh = () => {
  revalidatePath("/fund", "layout");
  revalidatePath("/");
};

export async function reportPaid(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireActive();
    const supabase = await createClient();
    const id = String(fd.get("due_id"));
    must(await supabase.rpc("report_due_paid", { p_due_id: id }));
    const { data } = await supabase.from("dues").select("title, amount").eq("id", id).single();
    after(() =>
      notify("mods", {
        title: "💸 Có người báo đã chuyển khoản",
        body: `${me.full_name}: ${data?.title ?? ""} – ${formatVND(data?.amount)}`,
        url: "/fund",
      }),
    );
    refresh();
    return { ok: "Đã báo người thu quỹ. Khoản này sẽ được xác nhận sớm!" };
  });
}

/** Xác nhận đã thu (admin hoặc đội trưởng) */
export async function confirmDue(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireMod();
    const supabase = await createClient();
    const id = String(fd.get("due_id"));
    must(await supabase.rpc("set_due_paid", { p_due_id: id, p_paid: true }));
    const { data } = await supabase.from("dues").select("*").eq("id", id).single();
    const due = data as Due | null;
    if (due?.member_id && due.member_id !== me.id) {
      after(() => notify([due.member_id!], { title: "✅ Đã xác nhận thanh toán", body: `${due.title} – ${formatVND(due.amount)}`, url: "/fund" }));
    }
    refresh();
  });
}

export async function markUnpaid(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const supabase = await createClient();
    must(await supabase.rpc("set_due_paid", { p_due_id: String(fd.get("due_id")), p_paid: false }));
    refresh();
  });
}

/** Báo đóng quỹ: tạo đợt thu cho các thành viên được chọn, số tiền theo mức cài đặt */
export async function createCollection(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireMod();
    const title = String(fd.get("title") ?? "").trim();
    const local = String(fd.get("deadline") ?? "");
    const memberIds = fd.getAll("member_ids").map(String).filter(Boolean);
    if (!title) return { error: "Nhập tên đợt thu" };
    if (!local) return { error: "Chọn hạn đóng" };
    if (memberIds.length === 0) return { error: "Chọn ít nhất 1 người phải đóng" };
    const deadline = vnLocalToISO(local);
    if (new Date(deadline).getTime() <= Date.now()) return { error: "Hạn đóng phải ở tương lai" };

    const supabase = await createClient();
    must(await supabase.rpc("create_fund_collection", { p_title: title, p_deadline: deadline, p_member_ids: memberIds }));
    const { data: s } = await supabase.from("settings").select("monthly_fee").eq("id", 1).single();
    after(() =>
      notify(
        memberIds,
        {
          title: `💰 Báo đóng quỹ: ${title}`,
          body: `${formatVND(s?.monthly_fee)} – hạn đóng ${formatDateTime(deadline)}. Vào thanh toán nhé!`,
          url: "/fund",
        },
        { excludeUserId: me.id },
      ),
    );
    refresh();
    return { ok: `Đã báo đóng quỹ cho ${memberIds.length} người` };
  });
}

/** Huỷ đợt thu: xoá các khoản chưa thu, khoản đã thu vẫn giữ trong lịch sử */
export async function cancelCollection(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const supabase = await createClient();
    must(await supabase.rpc("cancel_fund_collection", { p_id: String(fd.get("collection_id")) }));
    refresh();
  });
}

export async function deleteDue(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireAdmin();
    const supabase = await createClient();
    must(await supabase.from("dues").delete().eq("id", String(fd.get("due_id"))));
    refresh();
  });
}

export async function addCustomDue(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireAdmin();
    const title = String(fd.get("title") ?? "").trim();
    const amount = Number(fd.get("amount") || 0);
    const target = String(fd.get("member_id") ?? "");
    if (!title || amount <= 0) return { error: "Nhập nội dung và số tiền" };
    if (!target) return { error: "Chọn người phải đóng" };
    const supabase = await createClient();
    let ids: string[];
    if (target === "__core") {
      const { data } = await supabase.from("profiles").select("id").eq("status", "active").eq("is_core", true);
      ids = (data ?? []).map((r) => r.id);
    } else if (target === "__all") {
      const { data } = await supabase.from("profiles").select("id").eq("status", "active");
      ids = (data ?? []).map((r) => r.id);
    } else {
      ids = [target];
    }
    must(await supabase.from("dues").insert(ids.map((member_id) => ({ kind: "other", member_id, title, amount }))));
    after(() => notify(ids, { title: "💰 Khoản thu mới", body: `${title} – ${formatVND(amount)}`, url: "/fund" }));
    refresh();
    return { ok: `Đã tạo ${ids.length} khoản thu` };
  });
}

export async function addExpense(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireAdmin();
    const title = String(fd.get("title") ?? "").trim();
    const amount = Number(fd.get("amount") || 0);
    if (!title || amount <= 0) return { error: "Nhập nội dung và số tiền" };
    const supabase = await createClient();
    must(
      await supabase.from("expenses").insert({
        title,
        amount,
        spent_on: String(fd.get("spent_on") || "") || undefined,
        match_id: String(fd.get("match_id") ?? "") || null,
        created_by: me.id,
      }),
    );
    refresh();
    return { ok: "Đã ghi khoản chi" };
  });
}

export async function deleteExpense(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireAdmin();
    const supabase = await createClient();
    must(await supabase.from("expenses").delete().eq("id", String(fd.get("expense_id"))));
    refresh();
  });
}
