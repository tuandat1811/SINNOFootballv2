import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Coins, MapPin, Shuffle, Trash2, UserPlus, X } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Avatar, Badge, buttonClass, Card, cn, Columns, Field, Input, Main, PositionBadge, SectionTitle, Select, Side, StarInput } from "@/components/ui";
import { isMod, requireActive } from "@/lib/auth";
import { displayName, formatTime, formatVND, formatWeekdayDate, isoToVnLocal, isPast, shortName } from "@/lib/format";
import { slotKey, TEAM_META } from "@/lib/teams";
import { DEFAULT_SKILL, POSITIONS } from "@/lib/types";
import { addGuest, deleteMatch, removeFromTeams, removeGuest, setAttendance, setMatchStatus, updateMatch } from "./actions";
import { SettleFeeForm } from "./settle-fee-form";
import { AbsentButton } from "./absent-button";
import { getMatchData } from "./data";

export default async function MatchPage({ params }: PageProps<"/matches/[id]">) {
  const { id } = await params;
  const me = await requireActive();
  const mod = isMod(me);
  const data = await getMatchData(id);
  if (!data) notFound();
  const { match: m, members, byId, attendance, guests, going, notGoing, noAnswer, players, expenseTotal, guestDueStatus, memberDues, absentReasons } = data;
  const myStatus = attendance.get(me.id);
  const cancelled = m.status === "cancelled";
  const past = isPast(m.starts_at, m.duration_minutes);
  const playerMap = new Map(players.map((p) => [slotKey(p), p]));
  const myDue = memberDues.get(me.id);
  // Chốt tiền: mặc định tích người đã có khoản thu (nếu chốt rồi), chưa chốt thì tích người xác nhận tham gia
  const feeDefaultIds = m.member_fee != null ? [...memberDues.keys()] : going.map((p) => p.id);
  const DUE_BADGE = { paid: <Badge tone="green">Đã đóng</Badge>, pending: <Badge tone="yellow">Chờ xác nhận</Badge>, unpaid: <Badge tone="red">Chưa đóng</Badge> };

  return (
    <>
      <Link href="/schedule" className="mb-3 inline-block text-sm text-muted">← Lịch đá</Link>

      <Columns>
      <Main>
      {/* THẺ BUỔI ĐÁ */}
      <div className="relative overflow-hidden rounded-3xl bg-brand-navy p-5 text-white shadow-lg">
        <div aria-hidden className="absolute -right-6 -top-6 size-28 rotate-45 bg-brand-yellow/90" />
        <div aria-hidden className="absolute bottom-0 right-10 size-16 bg-brand-red" style={{ clipPath: "polygon(0 100%, 100% 100%, 100% 0)" }} />
        <div className="relative">
          {cancelled && <Badge tone="red">Đã huỷ</Badge>}
          <p className="text-sm capitalize opacity-80">{formatWeekdayDate(m.starts_at)}</p>
          <p className={cn("font-display text-5xl font-bold leading-tight", cancelled && "line-through opacity-60")}>{formatTime(m.starts_at)}</p>
          <div className="mt-2 space-y-1 text-sm opacity-90">
            {m.location && (
              <p className="flex items-center gap-1.5">
                <MapPin className="size-4" /> {m.location}
              </p>
            )}
            <p className="flex items-center gap-1.5">
              <Coins className="size-4" />{" "}
              {m.member_fee == null
                ? "Chưa chốt tiền – chốt sau trận"
                : `Đã chốt: ${formatVND(m.member_fee)}/người${m.guest_fee ? ` · ${formatVND(m.guest_fee)}/khách` : ""}`}
            </p>
            {m.note && <p className="pt-1">{m.note}</p>}
          </div>
          <div className="mt-4 flex gap-4 font-display">
            <div>
              <span className="text-3xl font-bold">{going.length + guests.length}</span>
              <span className="ml-1 text-sm opacity-80">người đá</span>
            </div>
            {guests.length > 0 && <div className="self-end text-sm opacity-80">({guests.length} khách)</div>}
          </div>
        </div>
      </div>

      {/* XÁC NHẬN */}
      {!cancelled && !past && (
        <Card className="mt-4">
          <p className="mb-2 text-sm font-medium">
            {myStatus === "yes"
              ? "Bạn đã xác nhận tham gia. Nếu bận, hãy báo vắng nhé."
              : myStatus === "no"
                ? "Bạn đã báo vắng buổi này. Rảnh thì bấm tham gia nhé."
                : "Bạn có tham gia buổi này không?"}
          </p>
          {/* Lựa chọn hiện tại hiển thị thành ô trạng thái (không bấm), nút còn lại để đổi ý */}
          <div className="grid grid-cols-2 gap-2">
            {myStatus === "yes" ? (
              <AttendanceChosen tone="green">Đã tham gia</AttendanceChosen>
            ) : (
              <ActionForm action={setAttendance}>
                <input type="hidden" name="match_id" value={m.id} />
                <SubmitButton name="status" value="yes" variant={myStatus ? "secondary" : "primary"} className="w-full">
                  ⚽ Tham gia
                </SubmitButton>
              </ActionForm>
            )}
            {myStatus === "no" ? (
              <AttendanceChosen tone="gray">Đã báo vắng</AttendanceChosen>
            ) : (
              <AbsentButton matchId={m.id} locked={!!m.teams_locked} label={myStatus === "yes" ? "Báo vắng" : "Vắng"} />
            )}
          </div>
        </Card>
      )}

      {/* ĐỘI HÌNH */}
      {m.teams && (m.teams_locked || mod) && (
        <>
          <SectionTitle action={!m.teams_locked && <Badge tone="yellow">Bản nháp</Badge>}>Đội hình</SectionTitle>
          <div className="space-y-3">
            {(["a", "b"] as const).map((t) => {
              const slots = m.teams![t].filter((s) => playerMap.has(slotKey(s)));
              const total = slots.reduce((s, x) => s + (playerMap.get(slotKey(x))?.skill ?? 0), 0);
              return (
                <Card key={t} className="p-0">
                  <div className={cn("flex flex-wrap items-center justify-between gap-x-2 rounded-t-2xl px-3 py-2", TEAM_META[t].color, t === "a" ? "text-white" : "text-brand-ink")}>
                    <span className="whitespace-nowrap font-display font-bold">{TEAM_META[t].name}</span>
                    <span className="text-right text-xs opacity-80">{slots.length} người{mod ? ` · ${total}đ` : ""}</span>
                  </div>
                  <ul className="divide-y divide-line">
                    {slots.map((s) => {
                      const p = playerMap.get(slotKey(s))!;
                      return (
                        <li key={slotKey(s)} className={cn("flex items-center gap-2 px-3 py-2 text-sm", s.id === me.id && "bg-brand-yellow/20 font-semibold")}>
                          <PositionBadge position={p.position ?? "–"} />
                          {/* Tên đầy đủ, tự xuống dòng khi dài */}
                          <span className="min-w-0 flex-1 break-words leading-snug">
                            {p.name}
                            {p.kind === "g" && <span className="ml-1 whitespace-nowrap text-[10px] font-normal text-muted">khách</span>}
                          </span>
                          {mod && m.teams_locked && !cancelled && (
                            <ActionForm action={removeFromTeams} inlineSuccess={false}>
                              <input type="hidden" name="match_id" value={m.id} />
                              <input type="hidden" name="kind" value={s.kind} />
                              <input type="hidden" name="slot_id" value={s.id} />
                              <SubmitButton
                                size="sm"
                                variant="ghost"
                                aria-label={`Xoá ${p.name} khỏi đội hình`}
                                confirm={`Xoá ${p.name} khỏi ${TEAM_META[t].name}?${p.kind === "m" && s.id !== me.id ? " Người này sẽ nhận thông báo." : ""}`}
                              >
                                <X className="size-4" />
                              </SubmitButton>
                            </ActionForm>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              );
            })}
          </div>
        </>
      )}
      {mod && !cancelled && (
        <Link href={`/matches/${m.id}/teams`} className={buttonClass("navy") + " mt-3 w-full"}>
          <Shuffle className="size-4" /> {m.teams ? "Chỉnh đội hình" : "Chia đội"}
        </Link>
      )}

      </Main>

      <Side>
      {/* DANH SÁCH */}
      <SectionTitle>Tham gia · {going.length}</SectionTitle>
      <Card className="p-0">
        {going.length === 0 && guests.length === 0 ? (
          <p className="p-4 text-sm text-muted">Chưa có ai xác nhận.</p>
        ) : (
          <ul className="divide-y divide-line">
            {going.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-2">
                <Avatar name={p.full_name} url={p.avatar_url} size={32} />
                <span className="min-w-0 flex-1 break-words py-0.5 text-sm leading-snug">
                  <span className="font-medium">{p.full_name}</span>
                  {p.nickname && <span className="text-muted"> ({p.nickname})</span>}
                </span>
                <PositionBadge position={p.position} />
              </li>
            ))}
            {guests.map((g) => (
              <li key={g.id} className="flex items-center gap-3 px-4 py-2">
                <span className="flex size-8 items-center justify-center rounded-full bg-brand-yellow text-xs font-bold">K</span>
                <span className="flex-1 text-sm">
                  <span className="font-medium">{g.name}</span>
                  <span className="text-muted"> · khách{g.invited_by ? ` của ${shortName(byId.get(g.invited_by) ?? { full_name: "?" })}` : ""}</span>
                </span>
                <PositionBadge position={g.position} />
                {mod && (
                  <ActionForm action={removeGuest}>
                    <input type="hidden" name="guest_id" value={g.id} />
                    <input type="hidden" name="match_id" value={m.id} />
                    <SubmitButton size="sm" variant="ghost" aria-label="Xoá khách" confirm={`Xoá khách ${g.name}?`}>
                      <Trash2 className="size-4" />
                    </SubmitButton>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {(notGoing.length > 0 || noAnswer.length > 0) && (
        <div className="mt-3 space-y-2 text-sm">
          {notGoing.length > 0 && (
            <p className="text-muted">
              <b className="text-fg">Vắng ({notGoing.length}):</b> {notGoing.map((p) => displayName(p) + (absentReasons.get(p.id) ? ` – “${absentReasons.get(p.id)}”` : "")).join(", ")}
            </p>
          )}
          {noAnswer.length > 0 && (
            <p className="text-muted">
              <b className="text-fg">Chưa trả lời ({noAnswer.length}):</b> {noAnswer.map((p) => displayName(p)).join(", ")}
            </p>
          )}
        </div>
      )}

      {/* TIỀN BUỔI ĐÁ CỦA MÌNH */}
      {myDue && myDue.status !== "paid" && (
        <Card className="mt-4 flex items-center gap-3">
          <Coins className="size-5 shrink-0 text-brand-red" />
          <p className="min-w-0 flex-1 text-sm">
            Tiền buổi này: <b>{formatVND(myDue.amount)}</b>
            {myDue.status === "pending" && <span className="text-muted"> · đang chờ xác nhận</span>}
          </p>
          {myDue.status === "unpaid" && (
            <Link href={`/fund/pay/${myDue.id}`} className={buttonClass("primary", "sm")}>Đóng tiền</Link>
          )}
        </Card>
      )}

      {/* QUẢN LÝ (mod) */}
      {mod && (
        <>
          {past && !cancelled && (
            <>
              <SectionTitle
                id="chot-tien"
                action={m.member_fee == null ? <Badge tone="red">Chưa chốt</Badge> : <Badge tone="green">{formatVND(m.member_fee)}/người</Badge>}
              >
                Chốt tiền buổi đá
              </SectionTitle>
              <Card>
                {memberDues.size > 0 && (
                  <ul className="mb-3 space-y-1 text-sm">
                    {[...memberDues].map(([uid, d]) => (
                      <li key={uid} className="flex items-center justify-between gap-2">
                        <span className="truncate">{shortName(byId.get(uid) ?? { full_name: "?" })} · {formatVND(d.amount)}</span>
                        {DUE_BADGE[d.status]}
                      </li>
                    ))}
                  </ul>
                )}
                <SettleFeeForm
                  key={[m.member_fee, m.guest_fee, m.fund_paid, m.total_cost, expenseTotal, ...feeDefaultIds].join()}
                  matchId={m.id}
                  people={members}
                  goingIds={going.map((p) => p.id)}
                  defaultIds={feeDefaultIds}
                  guests={guests.map((g) => ({
                    id: g.id,
                    name: g.name,
                    invitedBy: g.invited_by,
                    inviterName: g.invited_by ? byId.get(g.invited_by)?.full_name ?? null : null,
                    locked: !!g.invited_by && (guestDueStatus.get(g.id) === "paid" || guestDueStatus.get(g.id) === "pending"),
                  }))}
                  memberDues={Object.fromEntries(memberDues)}
                  defaults={{
                    memberFee: m.member_fee ?? null,
                    guestFee: m.guest_fee,
                    fundPaid: m.fund_paid ?? 0,
                    // Có khoản chi ghi thêm sau khi chốt thì tổng chi phí tối thiểu phải bằng số đã ghi
                    totalCost: m.total_cost != null ? Math.max(m.total_cost, expenseTotal) : expenseTotal > 0 ? expenseTotal : null,
                  }}
                  recordedCost={expenseTotal}
                  settled={m.member_fee != null}
                />
              </Card>
            </>
          )}

          <SectionTitle>Thêm khách vãng lai</SectionTitle>
          <Card>
            <div className="mb-3">
              <Alert tone="yellow">
                {m.member_fee == null
                  ? "Phí khách được chốt sau trận ở mục “Chốt tiền buổi đá”. Nếu chọn người mời, phí khách được gộp vào khoản của người mời."
                  : "Buổi này đã chốt tiền – thêm khách xong hãy bấm “Cập nhật” ở mục Chốt tiền để tính phí khách vào khoản của người mời."}
              </Alert>
            </div>
            <ActionForm action={addGuest} resetOnSuccess className="space-y-3">
              <input type="hidden" name="match_id" value={m.id} />
              <Field label="Tên khách">
                <Input name="name" required />
              </Field>
              <Field label="Khách của">
                <Select name="invited_by" defaultValue="">
                  <option value="">— Không ai (khách tự trả) —</option>
                  {members.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Vị trí">
                  <Select name="position" defaultValue="">
                    <option value="">—</option>
                    {POSITIONS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.value} – {p.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <StarInput name="skill" defaultValue={DEFAULT_SKILL} />
              </div>
              <SubmitButton className="w-full" variant="navy">
                <UserPlus className="size-4" /> Thêm khách
              </SubmitButton>
            </ActionForm>
          </Card>

          <SectionTitle>Sửa buổi đá</SectionTitle>
          <Card>
            <ActionForm action={updateMatch} className="space-y-3">
              <input type="hidden" name="match_id" value={m.id} />
              <Field label="Ngày giờ">
                <Input name="starts_at" type="datetime-local" defaultValue={isoToVnLocal(m.starts_at)} />
              </Field>
              <Field label="Sân">
                <Input name="location" defaultValue={m.location ?? ""} />
              </Field>
              <Field label="Ghi chú">
                <Input name="note" defaultValue={m.note ?? ""} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="notify" className="size-4 accent-brand-red" /> Gửi thông báo thay đổi cho mọi người
              </label>
              <SubmitButton className="w-full" variant="secondary">Lưu thay đổi</SubmitButton>
            </ActionForm>
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
              <ActionForm action={setMatchStatus}>
                <input type="hidden" name="match_id" value={m.id} />
                {cancelled ? (
                  <SubmitButton name="status" value="scheduled" variant="secondary" size="sm" className="w-full">
                    Khôi phục buổi đá
                  </SubmitButton>
                ) : (
                  <SubmitButton name="status" value="cancelled" variant="danger" size="sm" className="w-full" confirm="Huỷ buổi đá và thông báo cho mọi người?">
                    Huỷ buổi đá
                  </SubmitButton>
                )}
              </ActionForm>
              <ActionForm action={deleteMatch}>
                <input type="hidden" name="match_id" value={m.id} />
                <SubmitButton variant="ghost" size="sm" className="w-full" confirm="Xoá hẳn buổi đá này? Không thể hoàn tác.">
                  <Trash2 className="size-4" /> Xoá
                </SubmitButton>
              </ActionForm>
            </div>
          </Card>
        </>
      )}
      </Side>
      </Columns>
    </>
  );
}

function AttendanceChosen({ tone, children }: { tone: "green" | "gray"; children: ReactNode }) {
  return (
    <p
      role="status"
      className={cn(
        "flex h-11 items-center justify-center gap-1.5 rounded-xl text-[15px] font-semibold ring-1",
        tone === "green" ? "bg-success-soft text-success ring-success/30" : "bg-canvas text-muted ring-line",
      )}
    >
      <Check className="size-4" strokeWidth={3} /> {children}
    </p>
  );
}
