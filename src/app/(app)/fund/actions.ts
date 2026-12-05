"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireActive, requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { notify } from "@/lib/notify";
import { must, safe } from "@/lib/safe-action";
import { formatVND } from "@/lib/format";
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
      notify("admins", {
        title: "💸 Có người báo đã chuyển khoản",
        body: `${me.full_name}: ${data?.title ?? ""} – ${formatVND(data?.amount)}`,
        url: "/fund",
      }),
    );
    refresh();
    return { ok: "Đã báo admin. Khoản này sẽ được xác nhận sớm!" };
  });
}

export async function confirmDue(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireAdmin();
    const supabase = await createClient();
    const id = String(fd.get("due_id"));
    const { data } = must(
      await supabase
        .from("dues")
        .update({ status: "paid", paid_at: new Date().toISOString(), confirmed_by: me.id })
        .eq("id", id)
        .select("*")
        .single(),
    );
    const due = data as Due;
    if (due.member_id && due.member_id !== me.id) {
      after(() => notify([due.member_id!], { title: "✅ Đã xác nhận thanh toán", body: `${due.title} – ${formatVND(due.amount)}`, url: "/fund" }));
    }
    refresh();
  });
}

export async function markUnpaid(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireAdmin();
    const supabase = await createClient();
    must(
      await supabase
        .from("dues")
        .update({ status: "unpaid", paid_at: null, confirmed_by: null, reported_at: null })
        .eq("id", String(fd.get("due_id"))),
    );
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

export async function generateMonthly(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireAdmin();
    const period = String(fd.get("period") ?? "");
    const supabase = await createClient();
    const { data: n } = must(await supabase.rpc("generate_monthly_dues", { p_period: period }));
    if (n && n > 0) {
      const { data: rows } = await supabase.from("dues").select("member_id").eq("kind", "monthly").eq("period", period).eq("status", "unpaid");
      const ids = (rows ?? []).map((r) => r.member_id as string).filter(Boolean);
      const [y, m] = period.split("-");
      after(() => notify(ids, { title: `💰 Quỹ tháng ${m}/${y}`, body: "Đã có khoản quỹ tháng mới, vào thanh toán nhé!", url: "/fund" }));
    }
    refresh();
    return { ok: n ? `Đã tạo ${n} khoản quỹ tháng` : "Tất cả thành viên đã có khoản của kỳ này" };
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
