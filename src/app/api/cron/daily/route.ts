import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify, notifyEach } from "@/lib/notify";
import { formatDateTime, formatVND, vnDaysUntil } from "@/lib/format";

/**
 * Người "ngừng hoạt động" không nhận nhắc xác nhận tham gia / nhắc vote (vẫn nhận nhắc khoản tiền của mình).
 * Chạy mỗi ngày lúc 8h sáng (giờ VN) bởi Vercel Cron:
 *  - Buổi đá trong 36 giờ tới: nhắc người chưa xác nhận.
 *  - Đợt thu quỹ: nhắc người chưa đóng 1 ngày trước hạn và khi quá hạn (mỗi mốc 1 lần).
 *  - Đợt vote: nhắc người chưa vote vào ngày cách hạn chót 2 ngày và 1 ngày (mỗi mốc 1 lần).
 *  - Sáng hôm sau ngày đá: nhắc admin/đội trưởng chốt tiền buổi đá (mỗi buổi 1 lần).
 * Quỹ không còn tự tạo theo tháng: admin/đội trưởng "tạo khoản thu" ở trang Quỹ.
 */
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const admin = createAdminClient();
  const now = new Date();
  const report: Record<string, unknown> = {};

  // 1. Nhắc xác nhận tham gia
  const { data: matches } = await admin
    .from("matches")
    .select("id, starts_at, location")
    .eq("status", "scheduled")
    .gte("starts_at", now.toISOString())
    .lte("starts_at", new Date(now.getTime() + 36 * 3600_000).toISOString());
  for (const m of matches ?? []) {
    const [{ data: att }, { data: active }] = await Promise.all([
      admin.from("match_attendance").select("user_id").eq("match_id", m.id),
      admin.from("profiles").select("id").eq("status", "active").eq("is_dormant", false),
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

  // 2. Đợt thu quỹ: nhắc người chưa đóng 1 ngày trước hạn và khi đã quá hạn (mỗi mốc 1 lần)
  const { data: colls } = await admin
    .from("fund_collections")
    .select("id, title, amount, deadline, reminded_1d, reminded_overdue")
    .not("deadline", "is", null) // khoản thu không có hạn thì không nhắc
    .or("reminded_1d.eq.false,reminded_overdue.eq.false");
  const fundReminders: Record<string, number> = {};
  for (const c of colls ?? []) {
    const overdue = new Date(c.deadline).getTime() <= now.getTime();
    const stage = overdue
      ? !c.reminded_overdue ? "overdue" : null
      : vnDaysUntil(c.deadline, now) === 1 && !c.reminded_1d ? "1d" : null;
    if (!stage) continue;
    const { data: unpaid } = await admin
      .from("dues")
      .select("id, member_id")
      .eq("collection_id", c.id)
      .eq("status", "unpaid")
      .not("member_id", "is", null);
    const ids = (unpaid ?? []).map((d) => d.member_id as string);
    await notifyEach(
      (unpaid ?? []).map((d) => ({
        userId: d.member_id as string,
        payload: {
          title: stage === "1d" ? "💸 Ngày mai hết hạn đóng quỹ" : "⚠️ Đã quá hạn đóng quỹ",
          body: `${c.title} – ${formatVND(c.amount)}, hạn ${formatDateTime(c.deadline)}. Bấm để mở mã QR.`,
          url: `/fund/pay/${d.id}`,
        },
      })),
    );
    // Quá hạn thì không cần nhắc "trước 1 ngày" nữa
    await admin
      .from("fund_collections")
      .update(stage === "1d" ? { reminded_1d: true } : { reminded_1d: true, reminded_overdue: true })
      .eq("id", c.id);
    fundReminders[`${c.title} (${stage})`] = ids.length;
  }
  report.fundReminders = fundReminders;

  // 3. Nhắc vote trước hạn chót 2 ngày và 1 ngày
  const { data: rounds } = await admin
    .from("vote_rounds")
    .select("id, title, deadline, reminded_2d, reminded_1d")
    .gt("deadline", now.toISOString());
  const voteReminders: Record<string, number> = {};
  if (rounds?.length) {
    const { data: active } = await admin.from("profiles").select("id").eq("status", "active").eq("is_dormant", false);
    const activeIds = (active ?? []).map((p) => p.id as string);
    for (const r of rounds) {
      const days = vnDaysUntil(r.deadline, now);
      const stage = days === 2 && !r.reminded_2d ? "2d" : days === 1 && !r.reminded_1d ? "1d" : null;
      if (!stage) continue;

      const { data: props } = await admin.from("proposals").select("id").eq("round_id", r.id).eq("status", "open");
      const propIds = (props ?? []).map((p) => p.id as string);
      if (propIds.length === 0) continue; // chưa có khung giờ nào để vote

      const [{ data: votes }, { data: skips }] = await Promise.all([
        admin.from("proposal_votes").select("user_id").in("proposal_id", propIds),
        admin.from("vote_round_skips").select("user_id").eq("round_id", r.id),
      ]);
      // Người đã báo "Không đá được" cũng tính là đã trả lời
      const voted = new Set([...(votes ?? []), ...(skips ?? [])].map((v) => v.user_id as string));
      const missing = activeIds.filter((id) => !voted.has(id));
      if (missing.length) {
        await notify(missing, {
          title: stage === "2d" ? "🗳️ Còn 2 ngày để vote lịch đá" : "⏳ Ngày mai hết hạn vote!",
          body: `${r.title} – hạn chót ${formatDateTime(r.deadline)}. Bạn chưa chọn khung giờ nào.`,
          url: "/schedule",
        });
      }
      await admin
        .from("vote_rounds")
        .update(stage === "2d" ? { reminded_2d: true } : { reminded_1d: true })
        .eq("id", r.id);
      voteReminders[`${r.title} (${stage})`] = missing.length;
    }
  }
  report.voteReminders = voteReminders;

  // 4. Sáng hôm sau ngày đá: nhắc admin/đội trưởng chốt tiền (bỏ qua buổi huỷ / đã chốt / quá 3 ngày)
  const { data: played, error: playedErr } = await admin
    .from("matches")
    .select("id, starts_at, location")
    .eq("status", "scheduled")
    .eq("fee_reminded", false)
    .is("member_fee", null)
    .lt("starts_at", now.toISOString())
    .gte("starts_at", new Date(now.getTime() - 3 * 86400_000).toISOString());
  if (playedErr) console.error("fee reminders skipped", playedErr.message); // vd. chưa chạy migration 0013
  const feeReminders: string[] = [];
  for (const m of played ?? []) {
    if (vnDaysUntil(m.starts_at, now) > -1) continue; // đá hôm nay → để sáng mai
    const { count } = await admin
      .from("match_attendance")
      .select("user_id", { count: "exact", head: true })
      .eq("match_id", m.id)
      .eq("status", "yes");
    await notify("mods", {
      title: "💰 Chốt tiền buổi đá",
      body: `${formatDateTime(m.starts_at)}${m.location ? " · " + m.location : ""} – ${count ?? 0} người đi đá. Bấm để nhập số tiền và gửi cho mọi người.`,
      url: `/matches/${m.id}#chot-tien`,
    });
    await admin.from("matches").update({ fee_reminded: true }).eq("id", m.id);
    feeReminders.push(m.id);
  }
  report.feeReminders = feeReminders.length;

  return NextResponse.json({ ok: true, ...report });
}
