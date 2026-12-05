import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ChevronRight, QrCode, Trash2 } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Card, cn, Columns, Empty, Field, Input, Main, PageTitle, SectionTitle, Select, Side } from "@/components/ui";
import { isAdmin, requireActive } from "@/lib/auth";
import { currentPeriod, formatDate, formatVND, shortName } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Due, Expense, Match, Profile } from "@/lib/types";
import { addCustomDue, addExpense, confirmDue, deleteExpense, generateMonthly, markUnpaid } from "./actions";

export const metadata: Metadata = { title: "Quỹ" };

function periodOptions() {
  const now = new Date();
  return [-1, 0, 1].map((o) => currentPeriod(new Date(now.getFullYear(), now.getMonth() + o, 15)));
}

export default async function FundPage() {
  const me = await requireActive();
  const admin = isAdmin(me);
  const supabase = await createClient();
  const [{ data: summary }, { data: openDues }, { data: paidDues }, { data: expData }, { data: profData }, { data: matchData }] = await Promise.all([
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
  ]);

  const dues = [...(openDues ?? []), ...(paidDues ?? [])] as Due[];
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

      {/* ADMIN: CHỜ XÁC NHẬN */}
      {admin && (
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
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{who(d)}</p>
                    <p className="truncate text-xs text-muted">
                      {d.title} · mã SINNO {d.code}
                    </p>
                  </div>
                  <span className="text-sm font-bold">{formatVND(d.amount)}</span>
                  <ActionForm action={confirmDue}>
                    <input type="hidden" name="due_id" value={d.id} />
                    <SubmitButton size="sm">Xác nhận</SubmitButton>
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
                    {admin && (
                      <ActionForm action={confirmDue}>
                        <input type="hidden" name="due_id" value={d.id} />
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
                <summary className="cursor-pointer font-semibold">Tạo quỹ tháng</summary>
                <ActionForm action={generateMonthly} className="mt-3 flex items-end gap-2">
                  <Field label="Kỳ">
                    <Select name="period" defaultValue={currentPeriod()}>
                      {periodOptions().map((p) => (
                        <option key={p} value={p}>
                          Tháng {p.slice(5)}/{p.slice(0, 4)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <SubmitButton className="shrink-0">Tạo</SubmitButton>
                </ActionForm>
                <p className="mt-2 text-xs text-muted">
                  Tạo khoản quỹ tháng cho mọi thành viên chính thức (không tạo trùng). Hệ thống cũng tự tạo vào ngày 1 hằng tháng.
                </p>
              </details>
            </Card>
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
              {admin && r.in && (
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
