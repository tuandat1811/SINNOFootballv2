"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireActive, requireMod } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify, notifyEach } from "@/lib/notify";
import { must, safe } from "@/lib/safe-action";
import { formatDateTime, formatVND, isPast, vnLocalToISO } from "@/lib/format";
import type { ActionResult } from "@/lib/action-result";
import { DEFAULT_SKILL, type Teams } from "@/lib/types";

const refresh = (id: string) => {
  revalidatePath(`/matches/${id}`);
  revalidatePath("/schedule");
  revalidatePath("/");
};

export async function setAttendance(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireActive();
    const match_id = String(fd.get("match_id"));
    const status = fd.get("status") === "yes" ? "yes" : "no";
    const supabase = await createClient();
    const { data: m } = await supabase
      .from("matches")
      .select("teams_locked, status, starts_at, duration_minutes")
      .eq("id", match_id)
      .maybeSingle();
    if (!m) return { error: "Không tìm thấy buổi đá" };
    if (m.status === "cancelled") return { error: "Buổi đá đã bị huỷ" };
    if (isPast(m.starts_at, m.duration_minutes)) return { error: "Buổi đá đã kết thúc" };
    must(
      await supabase
        .from("match_attendance")
        .upsert({ match_id, user_id: me.id, status, updated_at: new Date().toISOString() }),
    );
    if (m.teams_locked && status === "no") {
      after(() =>
        notify("mods", { title: "Có người báo vắng sau khi chốt đội", body: `${me.full_name} báo không tham gia.`, url: `/matches/${match_id}` }),
      );
    }
    refresh(match_id);
  });
}

export async function addGuest(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const match_id = String(fd.get("match_id"));
    const name = String(fd.get("name") ?? "").trim();
    if (!name) return { error: "Nhập tên khách" };
    const supabase = await createClient();
    must(
      await supabase.rpc("add_match_guest", {
        p_match_id: match_id,
        p_name: name,
        p_invited_by: String(fd.get("invited_by") ?? "") || null,
        p_position: String(fd.get("position") ?? ""),
        p_skill: Math.max(1, Math.min(5, Math.round(Number(fd.get("skill") || DEFAULT_SKILL)))),
      }),
    );
    refresh(match_id);
    revalidatePath("/fund");
    return { ok: true };
  });
}

export async function removeGuest(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const supabase = await createClient();
    must(await supabase.rpc("remove_match_guest", { p_guest_id: String(fd.get("guest_id")) }));
    refresh(String(fd.get("match_id")));
    revalidatePath("/fund");
  });
}

/** Chốt (hoặc sửa) phí khách/đá lẻ của buổi – thường làm sau khi đá xong. */
export async function setGuestFee(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const match_id = String(fd.get("match_id"));
    const amount = Math.round(Number(fd.get("amount")));
    if (!Number.isFinite(amount) || amount < 0) return { error: "Số tiền không hợp lệ" };
    const supabase = await createClient();
    must(await supabase.rpc("set_guest_fees", { p_match_id: match_id, p_amount: amount }));

    if (amount > 0) {
      const { data: rows } = await supabase
        .from("dues")
        .select("id, member_id, guest_name")
        .eq("match_id", match_id)
        .eq("kind", "guest")
        .eq("status", "unpaid")
        .not("member_id", "is", null);
      if (rows?.length) {
        after(() =>
          notifyEach(
            rows.map((r) => ({
              userId: r.member_id as string,
              payload: {
                title: "💰 Phí khách đã được chốt",
                body: `Phí cho ${r.guest_name ?? "khách"} bạn mời: ${formatVND(amount)}. Bấm để mở mã QR.`,
                url: `/fund/pay/${r.id}`,
              },
            })),
          ),
        );
      }
    }
    refresh(match_id);
    revalidatePath("/fund");
    return { ok: amount > 0 ? `Đã chốt phí khách ${formatVND(amount)}/người` : "Đã đặt buổi này miễn phí cho khách" };
  });
}

/** Chốt tiền buổi đá cho người đi đá: tạo khoản thu + gửi thông báo kèm mã QR */
export async function settleMatchFee(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const match_id = String(fd.get("match_id"));
    const amount = Math.round(Number(fd.get("amount")));
    if (!Number.isFinite(amount) || amount < 0) return { error: "Số tiền không hợp lệ" };
    const picked = [...new Set(fd.getAll("member_ids").map(String).filter(Boolean))];
    if (amount > 0 && picked.length === 0) return { error: "Chọn ít nhất 1 người phải đóng" };
    const supabase = await createClient();
    const { data: changed } = must(
      await supabase.rpc("settle_match_fee", { p_match_id: match_id, p_amount: amount, p_member_ids: picked }),
    );
    // Chỉ những khoản mới tạo hoặc vừa đổi số tiền – chốt lại y hệt thì không báo lại
    const rows = (changed ?? []) as { due_id: string; member_id: string }[];
    if (rows.length) {
      const { data: m } = await supabase.from("matches").select("starts_at").eq("id", match_id).single();
      after(() =>
        notifyEach(
          rows.map((r) => ({
            userId: r.member_id,
            payload: {
              title: "💰 Tiền buổi đá",
              body: `${m ? formatDateTime(m.starts_at) + ": " : ""}${formatVND(amount)}/người. Bấm để mở mã QR.`,
              url: `/fund/pay/${r.due_id}`,
            },
          })),
        ),
      );
    }
    refresh(match_id);
    revalidatePath("/fund");
    if (amount === 0) return { ok: "Đã đặt buổi này miễn phí cho thành viên" };
    return { ok: rows.length ? `Đã gửi thông báo thu ${formatVND(amount)} cho ${rows.length} người` : "Đã lưu – không có ai cần báo lại" };
  });
}

export async function updateMatch(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const id = String(fd.get("match_id"));
    const local = String(fd.get("starts_at") ?? "");
    const supabase = await createClient();
    must(
      await supabase
        .from("matches")
        .update({
          ...(local ? { starts_at: vnLocalToISO(local) } : {}),
          location: String(fd.get("location") ?? "").trim() || null,
          note: String(fd.get("note") ?? "").trim() || null,
        })
        .eq("id", id),
    );
    if (fd.get("notify") === "on") {
      const { data: m } = await supabase.from("matches").select("starts_at, location").eq("id", id).single();
      if (m) {
        after(() =>
          notify("all-active", { title: "📝 Lịch đá thay đổi", body: `${formatDateTime(m.starts_at)}${m.location ? " · " + m.location : ""}`, url: `/matches/${id}` }),
        );
      }
    }
    refresh(id);
    return { ok: "Đã cập nhật buổi đá" };
  });
}

export async function setMatchStatus(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const id = String(fd.get("match_id"));
    const status = fd.get("status") === "cancelled" ? "cancelled" : "scheduled";
    const supabase = await createClient();
    const { data: m } = must(await supabase.from("matches").update({ status }).eq("id", id).select("starts_at").single());
    if (status === "cancelled" && m) {
      after(() => notify("all-active", { title: "❌ Huỷ buổi đá", body: `Buổi ${formatDateTime(m.starts_at)} đã bị huỷ.`, url: `/matches/${id}` }));
    }
    refresh(id);
  });
}

export async function deleteMatch(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const res = await safe(async () => {
    await requireMod();
    const supabase = await createClient();
    const id = String(fd.get("match_id"));
    // Xoá các khoản phí khách chưa thu của buổi này. Bảng dues chỉ admin được xoá (RLS),
    // nên dùng service role để đội trưởng xoá buổi đá cũng không để lại khoản "mồ côi".
    must(await createAdminClient().from("dues").delete().eq("match_id", id).eq("kind", "guest").neq("status", "paid"));
    must(await supabase.from("matches").delete().eq("id", id));
    revalidatePath("/schedule");
    revalidatePath("/");
  });
  if (!res?.error) redirect("/schedule");
  return res;
}

export async function saveTeams(matchId: string, teams: Teams, lock: boolean): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const supabase = await createClient();
    const { data: m } = must(
      await supabase.from("matches").update({ teams, teams_locked: lock }).eq("id", matchId).select("starts_at").single(),
    );
    if (lock && m) {
      const memberIds = [...teams.a, ...teams.b].filter((s) => s.kind === "m").map((s) => s.id);
      after(() =>
        notify(memberIds, { title: "👕 Đã có đội hình", body: `Xem bạn ở đội nào cho buổi ${formatDateTime(m.starts_at)}`, url: `/matches/${matchId}` }),
      );
    }
    refresh(matchId);
  });
}
