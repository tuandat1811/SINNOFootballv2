import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getSecondaryPositions, getSkills } from "@/lib/skills";
import { DEFAULT_SKILL, PROFILE_COLUMNS, type Guest, type Match, type Profile } from "@/lib/types";
import type { Player } from "@/lib/teams";

export async function getMatchData(id: string) {
  const supabase = await createClient();
  const [{ data: match }, { data: att }, { data: guests }, { data: profiles }, { data: exp }, { data: guestDues }, skills, secondary] = await Promise.all([
    supabase.from("matches").select("*").eq("id", id).maybeSingle(),
    supabase.from("match_attendance").select("user_id, status, reason").eq("match_id", id),
    supabase.from("match_guests").select("*").eq("match_id", id).order("created_at"),
    supabase.from("profiles").select(PROFILE_COLUMNS).eq("status", "active").order("full_name"),
    supabase.from("expenses").select("id, amount").eq("match_id", id),
    supabase.from("dues").select("id, kind, guest_id, member_id, status, amount").eq("match_id", id).in("kind", ["guest", "match"]),
    // Admin/đội trưởng nhận điểm mọi người; thành viên thường chỉ nhận điểm của mình (không dùng tới)
    getSkills(),
    // Vị trí phụ chỉ admin/đội trưởng nhận được (để chia đội); người khác nhận Map rỗng
    getSecondaryPositions(),
  ]);
  if (!match) return null;
  const members = (profiles ?? []) as Profile[];
  const byId = new Map(members.map((p) => [p.id, p]));
  const absentReasons = new Map(
    (att ?? []).filter((a) => a.status === "no" && a.reason).map((a) => [a.user_id as string, a.reason as string]),
  );
  const attendance = new Map((att ?? []).map((a) => [a.user_id as string, a.status as "yes" | "no"]));
  const guestList = (guests ?? []) as Guest[];

  const going = members.filter((p) => attendance.get(p.id) === "yes");
  const notGoing = members.filter((p) => attendance.get(p.id) === "no");
  // Người ngừng hoạt động không bị liệt vào "chưa trả lời"
  const noAnswer = members.filter((p) => !attendance.has(p.id) && !p.is_dormant);

  const players: Player[] = [
    ...going.map((p) => ({ kind: "m" as const, id: p.id, name: p.nickname || p.full_name, position: p.position, secondary: secondary.get(p.id), skill: skills.get(p.id) ?? DEFAULT_SKILL, avatar_url: p.avatar_url })),
    ...guestList.map((g) => ({
      kind: "g" as const,
      id: g.id,
      name: g.name,
      position: g.position,
      skill: g.skill,
      guestOf: g.invited_by ? byId.get(g.invited_by)?.full_name ?? null : null,
    })),
  ];

  // Chi phí buổi đã ghi ở trang Quỹ – không tính khoản "Quỹ trả" do chính phần chốt tiền tạo ra
  const fundExpenseId = (match as Match).fund_expense_id;
  const expenseTotal = (exp ?? []).filter((e) => e.id !== fundExpenseId).reduce((s, e) => s + (e.amount as number), 0);
  type DueStatus = "unpaid" | "pending" | "paid";
  const guestDueStatus = new Map(
    (guestDues ?? []).filter((d) => d.kind === "guest").map((d) => [d.guest_id as string, d.status as DueStatus]),
  );
  // Tiền buổi đá của từng thành viên (đã chốt)
  const memberDues = new Map(
    (guestDues ?? [])
      .filter((d) => d.kind === "match" && d.member_id)
      .map((d) => [d.member_id as string, { id: d.id as string, status: d.status as DueStatus, amount: d.amount as number }]),
  );

  return { match: match as Match, members, byId, attendance, guests: guestList, going, notGoing, noAnswer, players, expenseTotal, guestDueStatus, memberDues, absentReasons };
}
