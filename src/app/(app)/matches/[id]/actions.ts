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
    const reason = String(fd.get("reason") ?? "").trim().slice(0, 300) || null;
    const supabase = await createClient();
    const [{ data: m }, { data: prev }] = await Promise.all([
      supabase.from("matches").select("teams, teams_locked, status, starts_at, duration_minutes").eq("id", match_id).maybeSingle(),
      supabase.from("match_attendance").select("status").eq("match_id", match_id).eq("user_id", me.id).maybeSingle(),
    ]);
    if (!m) return { error: "Không tìm thấy buổi đá" };
    if (m.status === "cancelled") return { error: "Buổi đá đã bị huỷ" };
    if (isPast(m.starts_at, m.duration_minutes)) return { error: "Buổi đá đã kết thúc" };
    const prevStatus = (prev?.status ?? null) as "yes" | "no" | null;
    if (prevStatus === status) {
      refresh(match_id);
      return;
    }
    // Đội hình đã chốt mà báo vắng thì phải ghi lý do
    if (status === "no" && m.teams_locked && !reason) return { error: "Đội hình đã chốt – vui lòng ghi lý do vắng" };
    must(
      await supabase.from("match_attendance").upsert({
        match_id,
        user_id: me.id,
        status,
        reason: status === "no" ? reason : null,
        updated_at: new Date().toISOString(),
      }),
    );

    const url = `/matches/${match_id}`;
    const why = reason ? ` Lý do: “${reason}”.` : "";
    if (status === "no") {
      // Báo vắng: trigger trong DB (migration 0018) tự bỏ người này khỏi đội hình
      const teams = m.teams as Teams | null;
      const inTeam = (["a", "b"] as const).find((t) => teams?.[t]?.some((x) => x.kind === "m" && x.id === me.id));
      if (inTeam || m.teams_locked) {
        const removed = inTeam ? ` – đã tự bỏ khỏi ${inTeam === "a" ? "Đội Đỏ" : "Đội Vàng"}` : "";
        after(() =>
          notify(
            "mods",
            {
              title: m.teams_locked ? "🚫 Có người báo vắng sau khi chốt đội" : "🚫 Có người báo vắng (đội hình nháp)",
              body: `${me.full_name} báo không tham gia${removed}.${why} Xem lại đội hình nhé.`,
              url,
            },
            { excludeUserId: me.id },
          ),
        );
      }
    } else if (m.teams_locked) {
      // Tham gia sau khi đã chốt đội: chưa có trong đội hình → cần chia lại
      after(() =>
        notify(
          "mods",
          {
            title: prevStatus === "no" ? "🔄 Có người đổi ý, tham gia lại" : "➕ Có người tham gia sau khi chốt đội",
            body: `${me.full_name} ${prevStatus === "no" ? "đã báo vắng nhưng giờ tham gia được" : "vừa xác nhận tham gia"}. Cần chia đội lại.`,
            url: `/matches/${match_id}/teams`,
          },
          { excludeUserId: me.id },
        ),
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
/**
 * Chốt tiền buổi đá: tổng chi phí (khoản chi của quỹ, cộng dồn với khoản đã ghi) + phí người đá + phí khách gộp vào khoản của người mời.
 * Mỗi thành viên 1 khoản kèm mã QR; khách tự trả có khoản riêng.
 */
export async function settleMatchFee(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    await requireMod();
    const match_id = String(fd.get("match_id"));
    const money = (key: string) => {
      const raw = String(fd.get(key) ?? "").trim();
      return raw === "" ? null : Math.round(Number(raw));
    };
    const memberFee = money("member_fee");
    const guestFee = money("guest_fee");
    const fundPaid = money("fund_paid") ?? 0;
    const totalCost = money("total_cost");
    if (memberFee == null || guestFee == null) return { error: "Nhập phí mỗi người đá và phí mỗi khách (0 nếu miễn phí)" };
    if ([memberFee, guestFee, fundPaid, totalCost ?? 0].some((n) => !Number.isFinite(n) || n < 0)) {
      return { error: "Số tiền không hợp lệ" };
    }
    const picked = [...new Set(fd.getAll("member_ids").map(String).filter(Boolean))];
    if (memberFee > 0 && picked.length === 0) return { error: "Chọn ít nhất 1 người đi đá" };
    const supabase = await createClient();
    const { data: changed } = must(
      await supabase.rpc("settle_match_fees", {
        p_match_id: match_id,
        p_member_fee: memberFee,
        p_guest_fee: guestFee,
        p_fund_paid: fundPaid,
        p_total_cost: totalCost,
        p_member_ids: picked,
      }),
    );
    // Chỉ những khoản mới tạo hoặc vừa đổi số tiền – chốt lại y hệt thì không báo lại
    const rows = (changed ?? []) as { due_id: string; member_id: string; amount: number }[];
    if (rows.length) {
      const { data: m } = await supabase.from("matches").select("starts_at").eq("id", match_id).single();
      after(() =>
        notifyEach(
          rows.map((r) => ({
            userId: r.member_id,
            payload: {
              title: "💰 Tiền buổi đá",
              body: `${m ? formatDateTime(m.starts_at) + ": " : ""}bạn cần đóng ${formatVND(r.amount)}. Bấm để mở mã QR.`,
              url: `/fund/pay/${r.due_id}`,
            },
          })),
        ),
      );
    }
    refresh(match_id);
    revalidatePath("/fund");
    return { ok: rows.length ? `Đã chốt và gửi thông báo thu tiền cho ${rows.length} người` : "Đã lưu – không có ai cần báo lại" };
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

/** Bỏ 1 người (thành viên hoặc khách) khỏi đội hình ngay ở trang buổi đá, không cần mở trang chia đội. */
export async function removeFromTeams(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return safe(async () => {
    const me = await requireMod();
    const matchId = String(fd.get("match_id"));
    const kind = fd.get("kind") === "g" ? "g" : "m";
    const slotId = String(fd.get("slot_id"));
    const supabase = await createClient();
    const { data: m } = await supabase.from("matches").select("teams, starts_at").eq("id", matchId).maybeSingle();
    const teams = m?.teams as Teams | null;
    if (!m || !teams) return { error: "Buổi này chưa có đội hình" };
    const keep = (list: Teams["a"]) => list.filter((s) => !(s.kind === kind && s.id === slotId));
    const next: Teams = { ...teams, a: keep(teams.a), b: keep(teams.b) };
    if (next.a.length === teams.a.length && next.b.length === teams.b.length) {
      refresh(matchId);
      return { error: "Người này không còn trong đội hình" };
    }
    must(await supabase.from("matches").update({ teams: next }).eq("id", matchId));
    if (kind === "m" && slotId !== me.id) {
      after(() =>
        notify([slotId], {
          title: "👕 Đội hình thay đổi",
          body: `Bạn đã được bỏ ra khỏi đội hình buổi ${formatDateTime(m.starts_at)}.`,
          url: `/matches/${matchId}`,
        }),
      );
    }
    refresh(matchId);
  });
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
