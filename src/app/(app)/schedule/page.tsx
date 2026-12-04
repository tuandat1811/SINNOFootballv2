import type { Metadata } from "next";
import Link from "next/link";
import { Check, ChevronRight, MapPin, Plus, Trash2 } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Avatar, Badge, Card, cn, Empty, Field, Input, PageTitle, SectionTitle, Select } from "@/components/ui";
import { isMod, requireActive } from "@/lib/auth";
import { formatDateTime, formatTime, formatWeekdayDate, hoursAgoISO } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Match, Profile, Proposal } from "@/lib/types";
import { chooseProposal, createProposal, deleteProposal, toggleVote } from "./actions";

export const metadata: Metadata = { title: "Lịch đá" };

export default async function SchedulePage() {
  const me = await requireActive();
  const mod = isMod(me);
  const supabase = await createClient();
  const nowIso = hoursAgoISO(0);
  const recentIso = hoursAgoISO(3);

  const [{ data: proposalsData }, { data: votesData }, { data: profilesData }, { data: upcomingData }, { data: pastData }, { data: myAtt }] =
    await Promise.all([
      supabase.from("proposals").select("*").eq("status", "open").gte("starts_at", nowIso).order("starts_at"),
      supabase.from("proposal_votes").select("proposal_id, user_id"),
      supabase.from("profiles").select("id, full_name, nickname, avatar_url").eq("status", "active"),
      supabase.from("matches").select("*").gte("starts_at", recentIso).order("starts_at"),
      supabase.from("matches").select("*").lt("starts_at", recentIso).order("starts_at", { ascending: false }).limit(10),
      supabase.from("match_attendance").select("match_id, status").eq("user_id", me.id),
    ]);

  const proposals = (proposalsData ?? []) as Proposal[];
  const people = new Map(((profilesData ?? []) as Pick<Profile, "id" | "full_name" | "nickname" | "avatar_url">[]).map((p) => [p.id, p]));
  const votesBy = new Map<string, string[]>();
  for (const v of votesData ?? []) votesBy.set(v.proposal_id, [...(votesBy.get(v.proposal_id) ?? []), v.user_id]);
  const maxVotes = Math.max(0, ...proposals.map((p) => votesBy.get(p.id)?.length ?? 0));
  const attMap = new Map((myAtt ?? []).map((a) => [a.match_id, a.status as string]));
  const upcoming = (upcomingData ?? []) as Match[];
  const past = (pastData ?? []) as Match[];

  return (
    <>
      <PageTitle>Lịch đá</PageTitle>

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

      {/* VOTE */}
      <SectionTitle>Vote khung giờ</SectionTitle>
      {proposals.length === 0 ? (
        <Empty>Chưa có đề xuất nào. Hãy đề xuất một khung giờ bên dưới!</Empty>
      ) : (
        <div className="space-y-3">
          {proposals.map((p) => {
            const voters = votesBy.get(p.id) ?? [];
            const voted = voters.includes(me.id);
            const leading = voters.length > 0 && voters.length === maxVotes;
            const creator = p.created_by ? people.get(p.created_by) : null;
            return (
              <Card key={p.id} className={cn(leading && "ring-2 ring-brand-yellow")}>
                <div className="flex items-start gap-3">
                  <div className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-brand-navy py-1.5 text-white">
                    <span className="font-display text-xl font-bold leading-none">{formatTime(p.starts_at)}</span>
                    <span className="mt-0.5 text-[10px] opacity-80">{p.duration_minutes}′</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold capitalize">{formatWeekdayDate(p.starts_at)}</p>
                    {p.location && (
                      <p className="flex items-center gap-1 text-sm text-muted">
                        <MapPin className="size-3.5" /> {p.location}
                      </p>
                    )}
                    {p.note && <p className="mt-0.5 text-sm text-muted">{p.note}</p>}
                    <p className="mt-1 text-xs text-muted">Đề xuất bởi {creator?.nickname || creator?.full_name || "—"}</p>
                  </div>
                  {leading && <Badge tone="yellow">Dẫn đầu</Badge>}
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <div className="flex -space-x-2">
                    {voters.slice(0, 6).map((uid) => {
                      const u = people.get(uid);
                      return u ? <Avatar key={uid} name={u.full_name} url={u.avatar_url} size={28} /> : null;
                    })}
                  </div>
                  <span className="text-sm text-muted">{voters.length} vote</span>
                  <ActionForm action={toggleVote} className="ml-auto">
                    <input type="hidden" name="proposal_id" value={p.id} />
                    <input type="hidden" name="voted" value={voted ? "1" : "0"} />
                    <SubmitButton size="sm" variant={voted ? "navy" : "secondary"}>
                      {voted ? (
                        <>
                          <Check className="size-4" /> Đã vote
                        </>
                      ) : (
                        "Vote"
                      )}
                    </SubmitButton>
                  </ActionForm>
                </div>

                {(mod || p.created_by === me.id) && (
                  <div className="mt-3 flex justify-end gap-2 border-t border-line pt-3">
                    <ActionForm action={deleteProposal}>
                      <input type="hidden" name="proposal_id" value={p.id} />
                      <SubmitButton size="sm" variant="ghost" confirm="Xoá đề xuất này?">
                        <Trash2 className="size-4" /> Xoá
                      </SubmitButton>
                    </ActionForm>
                    {mod && (
                      <ActionForm action={chooseProposal}>
                        <input type="hidden" name="proposal_id" value={p.id} />
                        <SubmitButton size="sm" confirm={`Chốt lịch ${formatDateTime(p.starts_at)}?`}>
                          Chốt lịch này
                        </SubmitButton>
                      </ActionForm>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* ĐỀ XUẤT */}
      <div id="de-xuat" className="scroll-mt-16" />
      <SectionTitle>Đề xuất khung giờ</SectionTitle>
      <Card>
        <ActionForm action={createProposal} resetOnSuccess className="space-y-3">
          <Field label="Ngày giờ bắt đầu">
            <Input name="starts_at" type="datetime-local" required />
          </Field>
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <Field label="Sân">
              <Input name="location" placeholder="VD: Sân Bách Khoa" />
            </Field>
            <Field label="Thời lượng">
              <Select name="duration_minutes" defaultValue="90">
                <option value="60">60 phút</option>
                <option value="90">90 phút</option>
                <option value="120">120 phút</option>
              </Select>
            </Field>
          </div>
          <Field label="Ghi chú">
            <Input name="note" placeholder="Không bắt buộc" />
          </Field>
          <SubmitButton className="w-full" variant="navy">
            <Plus className="size-4" /> Đề xuất để mọi người vote
          </SubmitButton>
          {mod && (
            <SubmitButton name="direct" value="1" className="w-full" variant="secondary">
              Tạo luôn buổi đá (không cần vote)
            </SubmitButton>
          )}
        </ActionForm>
      </Card>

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
    </>
  );
}

function MatchRow({ m, att }: { m: Match; att?: string }) {
  return (
    <Link href={`/matches/${m.id}`}>
      <Card className="flex items-center gap-3 py-3 hover:ring-brand-navy/30">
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
