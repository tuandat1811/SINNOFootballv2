import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/lib/notify";
import { currentPeriod, formatDateTime, formatVND, TZ } from "@/lib/format";

/**
 * Chạy mỗi ngày lúc 8h sáng (giờ VN) bởi Vercel Cron:
 *  - Ngày 1: tạo quỹ tháng cho thành viên chính thức.
 *  - Buổi đá trong 36 giờ tới: nhắc người chưa xác nhận.
 *  - Thứ Hai: nhắc những ai còn nợ.
 */
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const admin = createAdminClient();
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, day: "numeric", weekday: "short" }).formatToParts(now);
  const day = Number(parts.find((p) => p.type === "day")!.value);
  const weekday = parts.find((p) => p.type === "weekday")!.value;
  const report: Record<string, unknown> = {};

  // 1. Quỹ tháng
  if (day === 1) {
    const period = currentPeriod(now);
    const { data: created, error } = await admin.rpc("generate_monthly_dues", { p_period: period });
    report.monthly = error?.message ?? created;
    if (!error && created > 0) {
      const { data: rows } = await admin.from("dues").select("member_id").eq("kind", "monthly").eq("period", period);
      await notify((rows ?? []).map((r) => r.member_id as string), {
        title: `💰 Quỹ tháng ${period.slice(5)}/${period.slice(0, 4)}`,
        body: "Đã có khoản quỹ tháng mới, vào thanh toán nhé!",
        url: "/fund",
      });
    }
  }

  // 2. Nhắc xác nhận tham gia
  const { data: matches } = await admin
    .from("matches")
    .select("id, starts_at, location")
    .eq("status", "scheduled")
    .gte("starts_at", now.toISOString())
    .lte("starts_at", new Date(now.getTime() + 36 * 3600_000).toISOString());
  for (const m of matches ?? []) {
    const [{ data: att }, { data: active }] = await Promise.all([
      admin.from("match_attendance").select("user_id").eq("match_id", m.id),
      admin.from("profiles").select("id").eq("status", "active"),
    ]);
    const answered = new Set((att ?? []).map((a) => a.user_id));
    const missing = (active ?? []).map((p) => p.id as string).filter((id) => !answered.has(id));
    if (missing.length) {
      await notify(missing, {
        title: "⏰ Sắp đá rồi!",
        body: `${formatDateTime(m.starts_at)}${m.location ? " · " + m.location : ""}. Bạn có tham gia không?`,
        url: `/matches/${m.id}`,
      });
    }
  }
  report.matchReminders = matches?.length ?? 0;

  // 3. Nhắc nợ mỗi thứ Hai
  if (weekday === "Mon") {
    const { data: unpaid } = await admin.from("dues").select("member_id, amount").eq("status", "unpaid").not("member_id", "is", null);
    const byMember = new Map<string, number>();
    for (const d of unpaid ?? []) byMember.set(d.member_id, (byMember.get(d.member_id) ?? 0) + d.amount);
    for (const [memberId, total] of byMember) {
      await notify([memberId], { title: "💸 Nhắc đóng quỹ", body: `Bạn còn ${formatVND(total)} chưa đóng.`, url: "/fund" });
    }
    report.debtReminders = byMember.size;
  }

  return NextResponse.json({ ok: true, ...report });
}
