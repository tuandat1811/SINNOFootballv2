import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, CalendarX, ChevronRight, Clock, Lock, Plus, Trash2 } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, cn, Columns, Empty, Field, Input, Main, PageTitle, SectionTitle, Side } from "@/components/ui";
import { isMod, requireActive } from "@/lib/auth";
import { deadlineLabel, formatDateTime, formatTime, formatWeekdayDate, hoursAgoISO, isoToVnLocal, isPast } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Match, Profile, Proposal, VoteRound } from "@/lib/types";
import { createProposal, createRound, deleteRound, updateRound } from "./actions";
import { RoundDecision } from "./round-decision";
import { SlotsInput } from "./slots-input";
import { VotePoll, type PollOption, type PollPerson } from "./vote-poll";

export const metadata: Metadata = { title: "Lịch đá" };

type Person = Pick<Profile, "id" | "full_name" | "nickname" | "avatar_url" | "is_dormant">;

export default async function SchedulePage() {
  const me = await requireActive();
  const mod = isMod(me);
  const supabase = await createClient();
  const nowIso = hoursAgoISO(0);
  // Lấy rộng 1 ngày rồi tách theo giờ KẾT THÚC thật (bắt đầu + thời lượng): buổi đã đá xong không còn là "sắp tới"
  const recentIso = hoursAgoISO(24);

  const [
    { data: proposalsData },
    { data: votesData },
    { data: profilesData },
    { data: upcomingData },
    { data: pastData },
    { data: myAtt },
    { data: roundsData },
    { data: skipsData },
  ] = await Promise.all([
    supabase.from("proposals").select("*").eq("status", "open").gte("starts_at", nowIso).order("starts_at"),
    supabase.from("proposal_votes").select("proposal_id, user_id"),
    supabase.from("profiles").select("id, full_name, nickname, avatar_url, is_dormant").eq("status", "active"),
    supabase.from("matches").select("*").gte("starts_at", recentIso).order("starts_at"),
    supabase.from("matches").select("*").lt("starts_at", recentIso).order("starts_at", { ascending: false }).limit(10),
    supabase.from("match_attendance").select("match_id, status").eq("user_id", me.id),
    // đợt còn hạn + đợt vừa hết hạn trong 3 ngày (để admin còn chốt lịch)
    supabase.from("vote_rounds").select("*").gte("deadline", hoursAgoISO(72)).order("deadline"),
    supabase.from("vote_round_skips").select("round_id, user_id"),
  ]);

  const proposals = (proposalsData ?? []) as Proposal[];
  // Đợt đã huỷ lịch quá 1 ngày thì ẩn đi
  const hideCancelledBefore = Date.parse(hoursAgoISO(24));
  const rounds = ((roundsData ?? []) as VoteRound[]).filter((r) => !r.cancelled_at || Date.parse(r.cancelled_at) > hideCancelledBefore);
  // Khung giờ còn mở nhưng thuộc đợt đã hết hạn lâu hơn 3 ngày → vẫn lấy đợt đó để hiển thị đúng (đã khoá)
  const missingRoundIds = [
    ...new Set(proposals.map((p) => p.round_id).filter((id): id is string => !!id && !rounds.some((r) => r.id === id))),
  ];
  if (missingRoundIds.length) {
    const { data } = await supabase.from("vote_rounds").select("*").in("id", missingRoundIds);
    rounds.unshift(...((data ?? []) as VoteRound[]).filter((r) => !r.cancelled_at || Date.parse(r.cancelled_at) > hideCancelledBefore));
    rounds.sort((a, b) => a.deadline.localeCompare(b.deadline));
  }
  const people = new Map(((profilesData ?? []) as Person[]).map((p) => [p.id, p]));
  // Khung giờ đã chốt của từng đợt (đợt đã chốt thì không hiện nút Chốt / Huỷ nữa)
  const roundIds = rounds.map((r) => r.id);
  const { data: chosenData } = roundIds.length
    ? await supabase.from("proposals").select("id, round_id, starts_at").eq("status", "chosen").in("round_id", roundIds).order("starts_at")
    : { data: [] as Pick<Proposal, "id" | "round_id" | "starts_at">[] };
  const chosenIds = (chosenData ?? []).map((p) => p.id);
  const { data: chosenMatches } = chosenIds.length
    ? await supabase.from("matches").select("id, proposal_id").in("proposal_id", chosenIds)
    : { data: [] as Pick<Match, "id" | "proposal_id">[] };
  const matchOf = new Map((chosenMatches ?? []).map((m) => [m.proposal_id, m.id]));
  const chosenBy = new Map<string, { starts_at: string; matchId?: string }[]>();
  for (const p of chosenData ?? [])
    chosenBy.set(p.round_id!, [...(chosenBy.get(p.round_id!) ?? []), { starts_at: p.starts_at, matchId: matchOf.get(p.id) }]);

  const votesBy = new Map<string, string[]>();
  for (const v of votesData ?? []) votesBy.set(v.proposal_id, [...(votesBy.get(v.proposal_id) ?? []), v.user_id]);
  const skipsBy = new Map<string, string[]>();
  for (const s of skipsData ?? []) skipsBy.set(s.round_id, [...(skipsBy.get(s.round_id) ?? []), s.user_id]);
  const toPerson = (uid: string): PollPerson[] => {
    const u = people.get(uid);
    return u ? [{ id: u.id, name: u.nickname || u.full_name, avatar: u.avatar_url }] : [];
  };
  const toOptions = (list: Proposal[]): PollOption[] =>
    list.map((p) => {
      const creator = p.created_by ? people.get(p.created_by) : null;
      const day = formatWeekdayDate(p.starts_at).replace(",", ""); // "thứ sáu 19/12"
      return {
        id: p.id,
        label: `${day.charAt(0).toUpperCase()}${day.slice(1)} · ${formatTime(p.starts_at)}`,
        sub: [p.location, p.note, creator && `đề xuất bởi ${creator.nickname || creator.full_name}`].filter(Boolean).join(" · ") || null,
        confirmText: `Chốt lịch ${formatDateTime(p.starts_at)}?`,
        voters: (votesBy.get(p.id) ?? []).flatMap(toPerson),
        canDelete: mod || p.created_by === me.id,
      };
    });
  const attMap = new Map((myAtt ?? []).map((a) => [a.match_id, a.status as string]));
  const recent = (upcomingData ?? []) as Match[];
  const upcoming = recent.filter((m) => !isPast(m.starts_at, m.duration_minutes));
  // Buổi vừa đá xong trong ngày lên đầu danh sách "đã đá"
  const past = [
    ...recent.filter((m) => isPast(m.starts_at, m.duration_minutes)).reverse(),
    ...((pastData ?? []) as Match[]),
  ].slice(0, 10);

  const loose = proposals.filter((p) => !p.round_id);

  return (
    <>
      <PageTitle>Lịch đá</PageTitle>

      <Columns>
        <Main>
          {/* BUỔI ĐÃ CHỐT */}
          <SectionTitle>Buổi đá sắp tới</SectionTitle>
          {upcoming.length === 0 ? (
            <Empty>Chưa có buổi nào được chốt.</Empty>
          ) : (
            <div className="space-y-2">
              {upcoming.map((m) => (
                <MatchRow key={m.id} m={m} att={attMap.get(m.id)} />
              ))}
            </div>
          )}

          {/* VOTE THEO ĐỢT */}
          <SectionTitle>Vote khung giờ</SectionTitle>
          {rounds.length === 0 && loose.length === 0 && (
            <Empty>
              {mod ? "Chưa có đợt vote nào. Hãy mở một đợt vote bên cạnh!" : "Chưa có đợt vote nào. Hãy đề xuất một khung giờ!"}
            </Empty>
          )}
          <div className="space-y-6">
            {rounds.map((r) => {
              const list = proposals.filter((p) => p.round_id === r.id);
              const skippers = skipsBy.get(r.id) ?? [];
              const voters = new Set([...list.flatMap((p) => votesBy.get(p.id) ?? []), ...skippers]);
              const expired = isPast(r.deadline);
              const iVoted = voters.has(me.id);
              const cancelled = !!r.cancelled_at;
              const chosen = chosenBy.get(r.id) ?? [];
              const options = toOptions(list);
              return (
                <section key={r.id}>
                  <Card className={cn(expired ? "bg-canvas" : "border-l-4 border-l-brand-red")}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-display text-lg font-bold">{r.title}</p>
                        <p className="flex items-center gap-1 text-sm text-muted">
                          <Clock className="size-3.5" /> Hạn chót: <span className="capitalize">{formatDateTime(r.deadline)}</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {cancelled ? (
                          <Badge tone="red">
                            <CalendarX className="mr-1 size-3" /> Đã huỷ lịch
                          </Badge>
                        ) : chosen.length > 0 ? (
                          <Badge tone="green">
                            <CalendarCheck className="mr-1 size-3" /> Đã chốt lịch
                          </Badge>
                        ) : expired ? (
                          <Badge>
                            <Lock className="mr-1 size-3" /> Đã khoá vote
                          </Badge>
                        ) : (
                          <Badge tone="red">{deadlineLabel(r.deadline)}</Badge>
                        )}
                        {!expired && (iVoted ? <Badge tone="green">Bạn đã vote</Badge> : <Badge tone="yellow">Bạn chưa vote</Badge>)}
                      </div>
                    </div>
                    {cancelled && (
                      <p className="mt-2 rounded-xl bg-brand-red/10 px-3 py-2 text-sm text-brand-red dark:bg-brand-red/20 dark:text-red-300">
                        <b>Lý do huỷ:</b> {r.cancel_reason}
                      </p>
                    )}
                    {chosen.map((c) => (
                      <Link
                        key={c.starts_at + (c.matchId ?? "")}
                        href={c.matchId ? `/matches/${c.matchId}` : "#"}
                        className="mt-2 flex items-center gap-2 rounded-xl bg-canvas px-3 py-2 text-sm font-semibold hover:ring-1 hover:ring-line"
                      >
                        <CalendarCheck className="size-4 shrink-0 text-accent" />
                        <span className="min-w-0 flex-1 capitalize">Đã chốt: {formatDateTime(c.starts_at)}</span>
                        <ChevronRight className="size-4 shrink-0 text-muted" />
                      </Link>
                    ))}
                    <p className="mt-2 text-sm">
                      <b>{voters.size}</b>
                      {/* Người ngừng hoạt động chỉ được tính khi họ có trả lời */}
                      <span className="text-muted">/{[...people.values()].filter((p) => !p.is_dormant || voters.has(p.id)).length} thành viên đã trả lời</span>
                      {!expired && list.length > 0 && <span className="text-muted"> · chạm để chọn, chọn được nhiều khung giờ</span>}
                    </p>
                    <div className="mt-3">
                      {list.length === 0 && (
                        <p className="mb-2 rounded-xl border border-dashed border-line px-3 py-4 text-center text-sm text-muted">
                          {expired ? "Đợt này không có khung giờ nào." : "Chưa có khung giờ nào – hãy đề xuất!"}
                        </p>
                      )}
                      <VotePoll
                        options={options}
                        meId={me.id}
                        mod={mod && !cancelled}
                        locked={expired}
                        roundId={r.id}
                        skippers={skippers.flatMap(toPerson)}
                      />
                    </div>
                    {mod && expired && !cancelled && chosen.length === 0 && (
                      <RoundDecision
                        roundId={r.id}
                        title={r.title}
                        options={options.map((o) => ({ id: o.id, label: o.label, sub: o.sub, votes: o.voters.length }))}
                      />
                    )}
                    {mod && (
                      <details className="mt-2 text-sm">
                        <summary className="cursor-pointer text-muted">Sửa hạn chót / xoá đợt</summary>
                        <ActionForm action={updateRound} className="mt-2 flex flex-wrap items-end gap-2">
                          <input type="hidden" name="round_id" value={r.id} />
                          <div className="min-w-40 flex-1">
                            <Field label="Tên đợt">
                              <Input name="title" defaultValue={r.title} />
                            </Field>
                          </div>
                          <div className="min-w-48 flex-1">
                            <Field label="Hạn chót">
                              <Input name="deadline" type="datetime-local" defaultValue={isoToVnLocal(r.deadline)} required />
                            </Field>
                          </div>
                          <SubmitButton size="sm" variant="secondary">Lưu</SubmitButton>
                        </ActionForm>
                        <ActionForm action={deleteRound} className="mt-2">
                          <input type="hidden" name="round_id" value={r.id} />
                          <SubmitButton size="sm" variant="ghost" confirm={`Xoá đợt "${r.title}" và toàn bộ khung giờ trong đợt?`}>
                            <Trash2 className="size-4" /> Xoá đợt vote
                          </SubmitButton>
                        </ActionForm>
                      </details>
                    )}
                  </Card>
                </section>
              );
            })}

            {loose.length > 0 && (
              <section>
                <Card>
                  <p className="font-display text-lg font-bold">Đề xuất khác</p>
                  <p className="text-sm text-muted">Không thuộc đợt vote nào, không có hạn chót</p>
                  <div className="mt-3">
                    <VotePoll options={toOptions(loose)} meId={me.id} mod={mod} locked={false} />
                  </div>
                </Card>
              </section>
            )}
          </div>
        </Main>

        <Side>
          {/* MỞ ĐỢT VOTE (admin/đội trưởng) */}
          {mod && (
            <>
              <SectionTitle>Mở đợt vote</SectionTitle>
              <Card>
                <ActionForm action={createRound} resetOnSuccess className="space-y-3">
                  <Field label="Tên đợt">
                    <Input name="title" placeholder="VD: Lịch đá tuần 15/12" required />
                  </Field>
                  <Field label="Hạn chót vote" hint="Thành viên chưa vote sẽ được nhắc lúc 8h sáng, 2 ngày và 1 ngày trước hạn chót.">
                    <Input name="deadline" type="datetime-local" required />
                  </Field>
                  <SlotsInput />
                  <Field label="Sân (áp dụng cho các khung giờ trên)">
                    <Input name="location" placeholder="Không bắt buộc" />
                  </Field>
                  <SubmitButton className="w-full">Mở đợt vote</SubmitButton>
                </ActionForm>
              </Card>
            </>
          )}

          {/* TẠO BUỔI ĐÁ TRỰC TIẾP (admin/đội trưởng) – không qua vote */}
          {mod && (
            <>
              <SectionTitle id="tao-buoi">Tạo buổi đá trực tiếp</SectionTitle>
              <Card>
                <ActionForm action={createProposal} resetOnSuccess className="space-y-3">
                  <input type="hidden" name="direct" value="1" />
                  <Field label="Ngày giờ bắt đầu">
                    <Input name="starts_at" type="datetime-local" required />
                  </Field>
                  <Field label="Sân">
                    <Input name="location" placeholder="VD: Sân Bách Khoa" />
                  </Field>
                  <Field label="Ghi chú">
                    <Input name="note" placeholder="Không bắt buộc" />
                  </Field>
                  <SubmitButton className="w-full" variant="secondary">
                    <Plus className="size-4" /> Tạo buổi đá (không cần vote)
                  </SubmitButton>
                </ActionForm>
                <p className="mt-2 text-xs text-muted">Muốn mọi người chọn giờ? Mở một đợt vote – ai cũng thêm được khung giờ ngay trong đợt.</p>
              </Card>
            </>
          )}

          {past.length > 0 && (
            <>
              <SectionTitle>Đã đá</SectionTitle>
              <div className="space-y-2 opacity-80">
                {past.map((m) => (
                  <MatchRow key={m.id} m={m} att={attMap.get(m.id)} />
                ))}
              </div>
            </>
          )}
        </Side>
      </Columns>
    </>
  );
}

function MatchRow({ m, att }: { m: Match; att?: string }) {
  return (
    <Link href={`/matches/${m.id}`}>
      <Card className="flex items-center gap-3 py-3 hover:ring-accent/30">
        <div className={cn("h-10 w-1 rounded-full", m.status === "cancelled" ? "bg-line" : "bg-brand-red")} />
        <div className="min-w-0 flex-1">
          <p className={cn("font-semibold capitalize", m.status === "cancelled" && "line-through opacity-60")}>
            {formatDateTime(m.starts_at)}
          </p>
          {m.location && <p className="truncate text-sm text-muted">{m.location}</p>}
        </div>
        {m.status === "cancelled" ? (
          <Badge>Đã huỷ</Badge>
        ) : att === "yes" ? (
          <Badge tone="green">Tham gia</Badge>
        ) : att === "no" ? (
          <Badge>Vắng</Badge>
        ) : (
          <Badge tone="red">Chưa trả lời</Badge>
        )}
        <ChevronRight className="size-4 text-muted" />
      </Card>
    </Link>
  );
}
