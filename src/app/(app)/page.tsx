import Link from "next/link";
import { CalendarPlus, ChevronRight, MapPin, Vote, Wallet } from "lucide-react";
import { PushToggle } from "@/components/push-toggle";
import { Badge, buttonClass, Card, Columns, Empty, Main, SectionTitle, Side } from "@/components/ui";
import { UnsettledMatches } from "@/components/unsettled-matches";
import { isMod, requireActive } from "@/lib/auth";
import { deadlineLabel, formatTime, formatVND, formatWeekdayDate, hoursAgoISO, isPast, shortName } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { slotKey, TEAM_META } from "@/lib/teams";
import type { Due, Match } from "@/lib/types";

export default async function HomePage() {
  const me = await requireActive();
  const supabase = await createClient();
  // Buổi đang đá vẫn hiện; đá xong (bắt đầu + thời lượng) thì chuyển sang buổi kế tiếp
  const recentIso = hoursAgoISO(24);

  const nowIso = hoursAgoISO(0);
  const [{ data: nextData }, { data: myDues }, { data: openData }, { data: myVotes }, { data: roundsData }, { data: mySkips }] = await Promise.all([
    supabase.from("matches").select("*").eq("status", "scheduled").gte("starts_at", recentIso).order("starts_at").limit(5),
    supabase.from("dues").select("*").eq("member_id", me.id).neq("status", "paid"),
    supabase.from("proposals").select("id, round_id").eq("status", "open").gte("starts_at", nowIso),
    supabase.from("proposal_votes").select("proposal_id").eq("user_id", me.id),
    supabase.from("vote_rounds").select("id, title, deadline").gt("deadline", nowIso).order("deadline"),
    supabase.from("vote_round_skips").select("round_id").eq("user_id", me.id),
  ]);
  const openList = openData ?? [];
  const openProposals = openList.length;
  const myVoteIds = new Set((myVotes ?? []).map((v) => v.proposal_id as string));
  const myOpenVotes = openList.filter((p) => myVoteIds.has(p.id)).length;
  const skippedRounds = new Set((mySkips ?? []).map((s) => s.round_id as string));
  // Đợt còn hạn, đã có khung giờ, mà mình chưa vote khung nào và chưa báo "Không đá được"
  const pendingRound = (roundsData ?? []).find((r) => {
    const inRound = openList.filter((p) => p.round_id === r.id);
    return inRound.length > 0 && !skippedRounds.has(r.id) && !inRound.some((p) => myVoteIds.has(p.id));
  });
  const next = ((nextData ?? []) as Match[]).find((m) => !isPast(m.starts_at, m.duration_minutes)) ?? null;
  const dues = (myDues ?? []) as Due[];
  const owe = dues.filter((d) => d.status === "unpaid").reduce((s, d) => s + d.amount, 0);

  let myAtt: string | undefined;
  let goingCount = 0;
  if (next) {
    const [{ data: att }, { count: guestCount }] = await Promise.all([
      supabase.from("match_attendance").select("user_id, status").eq("match_id", next.id),
      supabase.from("match_guests").select("id", { count: "exact", head: true }).eq("match_id", next.id),
    ]);
    myAtt = att?.find((a) => a.user_id === me.id)?.status;
    goingCount = (att?.filter((a) => a.status === "yes").length ?? 0) + (guestCount ?? 0);
  }
  const myTeam =
    next?.teams_locked && next.teams
      ? (["a", "b"] as const).find((t) => next.teams![t].some((s) => slotKey(s) === `m:${me.id}`))
      : undefined;

  return (
    <>
      <p className="text-sm text-muted">Xin chào,</p>
      <h1 className="font-display text-2xl font-bold">{shortName(me)} 👋</h1>

      <div className="mt-4">
        <PushToggle compact />
      </div>

      <Columns>
      <Main>
      {isMod(me) && <UnsettledMatches />}
      <SectionTitle>Buổi đá tiếp theo</SectionTitle>
      {next ? (
        <Link href={`/matches/${next.id}`} className="block">
          <div className="relative overflow-hidden rounded-3xl bg-brand-navy p-5 text-white shadow-lg">
            <div aria-hidden className="absolute -right-6 -top-6 size-28 rotate-45 bg-brand-yellow" />
            <div aria-hidden className="absolute bottom-0 right-12 size-14 bg-brand-red" style={{ clipPath: "polygon(0 100%, 100% 100%, 100% 0)" }} />
            <div className="relative">
              <p className="text-sm capitalize opacity-80">{formatWeekdayDate(next.starts_at)}</p>
              <p className="font-display text-5xl font-bold leading-tight">{formatTime(next.starts_at)}</p>
              {next.location && (
                <p className="flex items-center gap-1 text-sm opacity-90">
                  <MapPin className="size-4" /> {next.location}
                </p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/15 px-3 py-1 text-sm">{goingCount} người tham gia</span>
                {myAtt === "yes" && <span className="rounded-full bg-emerald-400/90 px-3 py-1 text-sm font-semibold text-brand-ink">Bạn tham gia</span>}
                {myAtt === "no" && <span className="rounded-full bg-white/15 px-3 py-1 text-sm">Bạn vắng</span>}
                {!myAtt && <span className="rounded-full bg-brand-red px-3 py-1 text-sm font-semibold">Xác nhận ngay →</span>}
                {myTeam && (
                  <span className={`rounded-full px-3 py-1 text-sm font-semibold ${TEAM_META[myTeam].color} ${myTeam === "b" ? "text-brand-ink" : ""}`}>
                    {TEAM_META[myTeam].name}
                  </span>
                )}
              </div>
            </div>
          </div>
        </Link>
      ) : (
        <Empty>Chưa có lịch đá nào được chốt.</Empty>
      )}
      </Main>

      <Side>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:mt-6">
        <Link href="/schedule">
          <Card className="h-full hover:ring-accent/30">
            <Vote className="size-6 text-accent" />
            <p className="mt-2 font-semibold">Vote lịch</p>
            <p className="text-sm text-muted">
              {openProposals} khung giờ{myOpenVotes ? ` · bạn đã vote ${myOpenVotes}` : ""}
            </p>
            {pendingRound && (
              <p className="mt-1 text-xs font-semibold text-brand-red">
                Bạn chưa vote · {deadlineLabel(pendingRound.deadline).toLowerCase()}
              </p>
            )}
          </Card>
        </Link>
        <Link href="/fund">
          <Card className="h-full hover:ring-brand-red/30">
            <Wallet className="size-6 text-brand-red" />
            <p className="mt-2 font-semibold">Quỹ của bạn</p>
            <p className="text-sm text-muted">{owe > 0 ? <b className="text-brand-red">Cần đóng {formatVND(owe)}</b> : "Đã đóng đủ ✓"}</p>
          </Card>
        </Link>
      </div>

      {dues.length > 0 && (
        <>
          <SectionTitle>Cần thanh toán</SectionTitle>
          <Card className="divide-y divide-line p-0">
            {dues.map((d) => (
              <Link key={d.id} href={`/fund/pay/${d.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-canvas">
                <span className="flex-1 text-sm font-medium">{d.title}</span>
                {d.status === "pending" ? <Badge tone="yellow">Chờ xác nhận</Badge> : <b className="text-sm text-brand-red">{formatVND(d.amount)}</b>}
                <ChevronRight className="size-4 text-muted" />
              </Link>
            ))}
          </Card>
        </>
      )}

      <Link href="/schedule" className={buttonClass("secondary") + " mt-6 w-full"}>
        <CalendarPlus className="size-4" /> Lịch đá &amp; vote khung giờ
      </Link>
      </Side>
      </Columns>
    </>
  );
}
