import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ChevronRight, Clock, Megaphone, QrCode, Trash2 } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, cn, Columns, Empty, Field, Input, Main, PageTitle, SectionTitle, Select, Side } from "@/components/ui";
import { isAdmin, isMod, requireActive } from "@/lib/auth";
import { deadlineLabel, formatDate, formatDateTime, formatVND, hoursAgoISO, isPast, shortName } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Due, Expense, FundCollection, Match, Profile } from "@/lib/types";
import { addCustomDue, addExpense, cancelCollection, confirmDue, createCollection, deleteExpense, markUnpaid } from "./actions";

export const metadata: Metadata = { title: "Quỹ" };

export default async function FundPage() {
  const me = await requireActive();
  const admin = isAdmin(me);
  const mod = isMod(me);
  const supabase = await createClient();
  const [
    { data: summary },
    { data: openDues },
    { data: paidDues },
    { data: expData },
    { data: profData },
    { data: matchData },
    { data: collData },
    { data: settingsData },
  ] = await Promise.all([
    supabase.from("fund_summary").select("*").single(),
    // Tất cả khoản chưa xong (không giới hạn, để khoản cũ không bị "rơi" khỏi danh sách nợ)
    supabase.from("dues").select("*").neq("status", "paid").order("created_at", { ascending: false }),
    // Khoản đã thu: chỉ cần gần đây cho lịch sử
    supabase.from("dues").select("*").eq("status", "paid").order("paid_at", { ascending: false }).limit(60),
    supabase.from("expenses").select("*").order("spent_on", { ascending: false }).limit(60),
    supabase.from("profiles").select("id, full_name, nickname, status, is_core").order("full_name"),
    admin
      ? supabase.from("matches").select("id, starts_at, location").order("starts_at", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] }),
    // Đợt thu còn hạn hoặc mới hết hạn trong 30 ngày
    supabase.from("fund_collections").select("*").gte("deadline", hoursAgoISO(24 * 30)).order("deadline"),
    supabase.from("settings").select("monthly_fee").eq("id", 1).single(),
  ]);

  const dues = [...(openDues ?? []), ...(paidDues ?? [])] as Due[];
  const fee = Number(settingsData?.monthly_fee ?? 0);
  const allCollections = (collData ?? []) as FundCollection[];
  // Mỗi đợt: số khoản, số đã đóng (đếm riêng để không phụ thuộc giới hạn lịch sử)
  const collectionStats = new Map<string, { total: number; paid: number; unpaidNames: string[] }>();
  if (allCollections.length) {
    const { data: rows } = await supabase
      .from("dues")
      .select("collection_id, member_id, status")
      .in("collection_id", allCollections.map((c) => c.id));
    for (const r of rows ?? []) {
      const st = collectionStats.get(r.collection_id) ?? { total: 0, paid: 0, unpaidNames: [] };
      st.total++;
      if (r.status === "paid") st.paid++;
      else if (r.status === "unpaid" && r.member_id) st.unpaidNames.push(r.member_id);
      collectionStats.set(r.collection_id, st);
    }
  }
  // Hiện đợt còn hạn, hoặc đã quá hạn mà còn người chưa đóng
  const collections = allCollections.filter((c) => {
    const st = collectionStats.get(c.id);
    return !isPast(c.deadline) || (st && st.paid < st.total);
  });
  const expenses = (expData ?? []) as Expense[];
  const people = new Map(((profData ?? []) as Profile[]).map((p) => [p.id, p]));
  const income = Number(summary?.total_income ?? 0);
  const expense = Number(summary?.total_expense ?? 0);
  const outstanding = Number(summary?.total_outstanding ?? 0);

  const mine = dues.filter((d) => d.member_id === me.id && d.status !== "paid");
  const pendingConfirm = dues.filter((d) => d.status === "pending");
  const unpaid = dues.filter((d) => d.status === "unpaid");
  const unpaidByPerson = new Map<string, Due[]>();
  for (const d of unpaid) {
    const key = d.member_id ?? `guest:${d.guest_name}`;
    unpaidByPerson.set(key, [...(unpaidByPerson.get(key) ?? []), d]);
  }
  const who = (d: Due) =>
    d.member_id ? shortName(people.get(d.member_id) ?? { full_name: "?" }) : `${d.guest_name ?? "Khách"} (khách)`;

  type Row = { id: string; date: string; title: string; amount: number; in: boolean; sub?: string; expenseId?: string };
  const history: Row[] = [
    ...dues
      .filter((d) => d.status === "paid")
      .map((d) => ({ id: d.id, date: d.paid_at ?? d.created_at, title: d.title, amount: d.amount, in: true, sub: who(d) })),
    ...expenses.map((e) => ({ id: e.id, date: e.spent_on, title: e.title, amount: e.amount, in: false, expenseId: e.id })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 40);

  return (
    <>
      <PageTitle>Quỹ CLB</PageTitle>

      <Columns>
      <Main>
      {/* SỐ DƯ */}
      <div className="relative overflow-hidden rounded-3xl bg-brand-red p-5 text-white shadow-lg">
        <div aria-hidden className="absolute -right-8 -top-8 size-32 rotate-45 bg-brand-yellow" />
        <div aria-hidden className="absolute -bottom-6 right-16 size-20 bg-brand-navy" style={{ clipPath: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)" }} />
        <div className="relative">
          <p className="text-sm opacity-90">Số dư hiện tại</p>
          <p className="font-display text-4xl font-bold">{formatVND(income - expense)}</p>
          <div className="mt-3 flex gap-4 text-sm">
            <span className="flex items-center gap-1">
              <ArrowDownLeft className="size-4" /> Thu {formatVND(income)}
            </span>
            <span className="flex items-center gap-1">
              <ArrowUpRight className="size-4" /> Chi {formatVND(expense)}
            </span>
          </div>
          <p className="mt-1 text-xs opacity-80">Còn phải thu: {formatVND(outstanding)}</p>
        </div>
      </div>

      {/* CỦA TÔI */}
      <SectionTitle>Khoản của bạn</SectionTitle>
      {mine.length === 0 ? (
        <Empty>🎉 Bạn không còn khoản nào cần đóng.</Empty>
      ) : (
        <div className="space-y-2">
          {mine.map((d) => (
            <Link key={d.id} href={`/fund/pay/${d.id}`}>
              <Card className="flex items-center gap-3 py-3 hover:ring-brand-red/40">
                <div className="flex size-10 items-center justify-center rounded-xl bg-brand-red/10 text-brand-red">
                  <QrCode className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{d.title}</p>
                  <p className="text-sm font-bold text-brand-red">{formatVND(d.amount)}</p>
                </div>
                {d.status === "pending" ? <Badge tone="yellow">Chờ xác nhận</Badge> : <Badge tone="red">Thanh toán</Badge>}
                <ChevronRight className="size-4 text-muted" />
              </Card>
            </Link>
          ))}
        </div>
      )}

      {/* ĐỢT THU QUỸ */}
      {collections.length > 0 && (
        <>
          <SectionTitle>Đợt thu quỹ</SectionTitle>
          <div className="space-y-2">
            {collections.map((c) => {
              const st = collectionStats.get(c.id) ?? { total: 0, paid: 0, unpaidNames: [] };
              const overdue = isPast(c.deadline);
              return (
                <Card key={c.id} className={cn(!overdue && "border-l-4 border-l-brand-red")}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display text-lg font-bold">{c.title}</p>
                      <p className="flex items-center gap-1 text-sm text-muted">
                        <Clock className="size-3.5" /> Hạn đóng: <span className="capitalize">{formatDateTime(c.deadline)}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="navy">{formatVND(c.amount)}/người</Badge>
                      {overdue ? <Badge tone="red">Quá hạn</Badge> : <Badge tone="yellow">{deadlineLabel(c.deadline)}</Badge>}
                    </div>
                  </div>
                  <p className="mt-2 text-sm">
                    <b>{st.paid}</b>
                    <span className="text-muted">/{st.total} người đã đóng</span>
                  </p>
                  {st.unpaidNames.length > 0 && (
                    <p className="mt-1 text-sm text-muted">
                      Chưa đóng: {st.unpaidNames.map((id) => shortName(people.get(id) ?? { full_name: "?" })).join(", ")}
                    </p>
                  )}
                  {mod && (
                    <ActionForm action={cancelCollection} className="mt-2">
                      <input type="hidden" name="collection_id" value={c.id} />
                      <SubmitButton size="sm" variant="ghost" confirm={`Huỷ đợt "${c.title}"? Các khoản chưa đóng sẽ bị xoá, khoản đã đóng vẫn giữ.`}>
                        <Trash2 className="size-4" /> Huỷ đợt thu
                      </SubmitButton>
                    </ActionForm>
                  )}
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* BÁO ĐÓNG QUỸ (admin / đội trưởng) */}
      {mod && (
        <>
          <SectionTitle>Báo đóng quỹ</SectionTitle>
          <Card>
            {fee <= 0 ? (
              <p className="text-sm text-muted">
                Chưa cài mức đóng quỹ. {admin ? <Link href="/admin" className="font-semibold text-accent underline">Cài trong trang Quản trị</Link> : "Nhờ admin cài trong trang Quản trị."}
              </p>
            ) : (
              <ActionForm action={createCollection} resetOnSuccess className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Tên đợt thu">
                    <Input name="title" placeholder="VD: Quỹ đợt 1 – tháng 12" required />
                  </Field>
                  <Field label="Hạn đóng" hint="Người chưa đóng được nhắc 1 ngày trước hạn và khi quá hạn.">
                    <Input name="deadline" type="datetime-local" required />
                  </Field>
                </div>
                <p className="text-sm">
                  Số tiền mỗi người: <b>{formatVND(fee)}</b>
                  <span className="text-muted"> (theo mức cài đặt)</span>
                </p>
                <fieldset>
                  <legend className="mb-1 text-sm font-medium">Người phải đóng</legend>
                  <div className="grid max-h-64 grid-cols-1 gap-1 overflow-y-auto rounded-xl bg-canvas p-2 sm:grid-cols-2">
                    {[...people.values()]
                      .filter((p) => p.status === "active")
                      .map((p) => (
                        <label key={p.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface">
                          <input type="checkbox" name="member_ids" value={p.id} defaultChecked={p.is_core} className="size-4 accent-brand-red" />
                          <span className="truncate">{p.full_name}</span>
                          {!p.is_core && <span className="text-xs text-muted">vãng lai</span>}
                        </label>
                      ))}
                  </div>
                  <p className="mt-1 text-xs text-muted">Mặc định chọn sẵn thành viên chính thức.</p>
                </fieldset>
                <SubmitButton className="w-full">
                  <Megaphone className="size-4" /> Báo đóng quỹ
                </SubmitButton>
              </ActionForm>
            )}
          </Card>
        </>
      )}

      {/* CHỜ XÁC NHẬN (admin / đội trưởng) */}
      {mod && (
        <>
          <SectionTitle action={pendingConfirm.length > 0 && <Badge tone="red">{pendingConfirm.length}</Badge>}>
            Chờ xác nhận
          </SectionTitle>
          {pendingConfirm.length === 0 ? (
            <Empty>Không có khoản nào chờ xác nhận.</Empty>
          ) : (
            <Card className="divide-y divide-line p-0">
              {pendingConfirm.map((d) => (
                <div key={d.id} className="flex items-center gap-3 px-4 py-3">
                  <Link href={`/fund/pay/${d.id}`} className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{who(d)}</p>
                    <p className="truncate text-xs text-muted">
                      {d.title} · mã SINNO {d.code}
                    </p>
                  </Link>
                  <span className="text-sm font-bold">{formatVND(d.amount)}</span>
                  <ActionForm action={confirmDue} inlineSuccess={false}>
                    <input type="hidden" name="due_id" value={d.id} />
                    <input type="hidden" name="from" value="pending" />
                    <SubmitButton size="sm">{d.kind === "fund" ? "Xác nhận đóng quỹ" : "Xác nhận"}</SubmitButton>
                  </ActionForm>
                </div>
              ))}
            </Card>
          )}
        </>
      )}

      {/* CHƯA ĐÓNG */}
      <SectionTitle>Chưa đóng</SectionTitle>
      {unpaidByPerson.size === 0 ? (
        <Empty>Mọi người đã đóng đủ 👏</Empty>
      ) : (
        <Card className="divide-y divide-line p-0">
          {[...unpaidByPerson.entries()].map(([key, list]) => (
            <details key={key} className="group px-4 py-3">
              <summary className="flex cursor-pointer list-none items-center gap-2">
                <span className="flex-1 text-sm font-semibold">{who(list[0])}</span>
                <Badge tone="red">{list.length} khoản</Badge>
                <span className="w-24 text-right text-sm font-bold">{formatVND(list.reduce((s, d) => s + d.amount, 0))}</span>
              </summary>
              <ul className="mt-2 space-y-1.5">
                {list.map((d) => (
                  <li key={d.id} className="flex items-center gap-2 text-sm text-muted">
                    <span className="flex-1">{d.title}</span>
                    <span>{formatVND(d.amount)}</span>
                    {mod && (
                      <ActionForm action={confirmDue}>
                        <input type="hidden" name="due_id" value={d.id} />
                        <input type="hidden" name="from" value="unpaid" />
                        <SubmitButton size="sm" variant="secondary" confirm={`Đánh dấu "${d.title}" của ${who(d)} là đã thu?`}>
                          Đã thu
                        </SubmitButton>
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </Card>
      )}

      {/* ADMIN TOOLS */}
      {admin && (
        <>
          <SectionTitle>Công cụ thủ quỹ</SectionTitle>
          <div className="grid items-start gap-2 md:grid-cols-2">
            <Card>
              <details>
                <summary className="cursor-pointer font-semibold">Thêm khoản thu khác</summary>
                <ActionForm action={addCustomDue} resetOnSuccess className="mt-3 space-y-3">
                  <Field label="Thu của">
                    <Select name="member_id" required defaultValue="">
                      <option value="" disabled>— Chọn —</option>
                      <option value="__core">Tất cả thành viên chính thức</option>
                      <option value="__all">Tất cả thành viên</option>
                      {[...people.values()]
                        .filter((p) => p.status === "active")
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.full_name}
                          </option>
                        ))}
                    </Select>
                  </Field>
                  <Field label="Nội dung">
                    <Input name="title" placeholder="VD: Tiền áo đấu" required />
                  </Field>
                  <Field label="Số tiền mỗi người (đ)">
                    <Input name="amount" type="number" min={1000} step={1000} required />
                  </Field>
                  <SubmitButton className="w-full" variant="navy">Tạo khoản thu</SubmitButton>
                </ActionForm>
              </details>
            </Card>
            <Card>
              <details>
                <summary className="cursor-pointer font-semibold">Ghi khoản chi</summary>
                <ActionForm action={addExpense} resetOnSuccess className="mt-3 space-y-3">
                  <Field label="Nội dung">
                    <Input name="title" placeholder="VD: Tiền sân, nước" required />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Số tiền (đ)">
                      <Input name="amount" type="number" min={1000} step={1000} required />
                    </Field>
                    <Field label="Ngày">
                      <Input name="spent_on" type="date" />
                    </Field>
                  </div>
                  <Field label="Buổi đá (không bắt buộc)">
                    <Select name="match_id" defaultValue="">
                      <option value="">—</option>
                      {((matchData ?? []) as Pick<Match, "id" | "starts_at" | "location">[]).map((m) => (
                        <option key={m.id} value={m.id}>
                          {formatDate(m.starts_at)} {m.location ?? ""}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <SubmitButton className="w-full" variant="navy">Ghi chi</SubmitButton>
                </ActionForm>
              </details>
            </Card>
          </div>
        </>
      )}

      </Main>

      <Side>
      {/* LỊCH SỬ */}
      <SectionTitle>Lịch sử thu chi</SectionTitle>
      {history.length === 0 ? (
        <Empty>Chưa có giao dịch nào.</Empty>
      ) : (
        <Card className="divide-y divide-line p-0">
          {history.map((r) => (
            <div key={r.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className={cn("flex size-8 items-center justify-center rounded-full", r.in ? "bg-success-soft text-success" : "bg-brand-red/10 text-brand-red")}>
                {r.in ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{r.title}</p>
                <p className="text-xs text-muted">
                  {formatDate(r.date)}
                  {r.sub && ` · ${r.sub}`}
                </p>
              </div>
              <span className={cn("text-sm font-bold", r.in ? "text-success" : "text-brand-red")}>
                {r.in ? "+" : "−"}
                {formatVND(r.amount)}
              </span>
              {admin && r.expenseId && (
                <ActionForm action={deleteExpense}>
                  <input type="hidden" name="expense_id" value={r.expenseId} />
                  <SubmitButton size="sm" variant="ghost" aria-label="Xoá" confirm="Xoá khoản chi này?">
                    <Trash2 className="size-4" />
                  </SubmitButton>
                </ActionForm>
              )}
              {mod && r.in && (
                <ActionForm action={markUnpaid}>
                  <input type="hidden" name="due_id" value={r.id} />
                  <SubmitButton size="sm" variant="ghost" aria-label="Huỷ xác nhận" confirm="Huỷ xác nhận khoản thu này (chuyển về chưa đóng)?">
                    ↺
                  </SubmitButton>
                </ActionForm>
              )}
            </div>
          ))}
        </Card>
      )}
      </Side>
      </Columns>
    </>
  );
}
