"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Coins } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Badge, cn, Field, Input } from "@/components/ui";
import { MemberChecklist } from "@/app/(app)/fund/member-checklist";
import { formatVND } from "@/lib/format";
import { settleMatchFee } from "./actions";

type DueStatus = "unpaid" | "pending" | "paid";

export interface SettleGuest {
  id: string;
  name: string;
  invitedBy: string | null;
  inviterName: string | null;
  /** Đã đóng / đang chờ xác nhận khoản riêng (cách cũ) → không tính lại */
  locked: boolean;
}

interface Values {
  picked: Set<string>;
  memberFee: number;
  guestFee: number;
  fundPaid: number;
  totalCost: number;
}

const num = (v: FormDataEntryValue | null) => Math.max(0, Math.round(Number(v) || 0));

/**
 * Chốt tiền buổi đá: quỹ trả + phí mỗi người đá + phí mỗi khách (gộp vào khoản của người mời).
 * Bảng "Ai trả bao nhiêu" và phần đối chiếu tính lại ngay khi sửa form.
 */
export function SettleFeeForm({
  matchId,
  people,
  goingIds,
  defaultIds,
  guests,
  memberDues,
  defaults,
  recordedCost,
  settled,
}: {
  matchId: string;
  people: { id: string; full_name: string; is_core: boolean; is_dormant?: boolean }[];
  goingIds: string[];
  defaultIds: string[];
  guests: SettleGuest[];
  memberDues: Record<string, { status: DueStatus; amount: number }>;
  defaults: { memberFee: number | null; guestFee: number | null; fundPaid: number; totalCost: number | null };
  /** Khoản chi đã ghi cho buổi này ở trang Quỹ (tiền sân quỹ đã ứng…) – đã nằm trong tổng chi phí */
  recordedCost: number;
  settled: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [v, setV] = useState<Values>({
    picked: new Set(defaultIds),
    memberFee: defaults.memberFee ?? 0,
    guestFee: defaults.guestFee ?? 0,
    fundPaid: defaults.fundPaid,
    totalCost: defaults.totalCost ?? 0,
  });

  const read = useCallback(() => {
    const form = box.current?.closest("form");
    if (!form) return;
    const fd = new FormData(form);
    setV({
      picked: new Set(fd.getAll("member_ids").map(String)),
      memberFee: num(fd.get("member_fee")),
      guestFee: num(fd.get("guest_fee")),
      fundPaid: num(fd.get("fund_paid")),
      totalCost: num(fd.get("total_cost")),
    });
  }, []);
  // Nút chọn nhanh đổi checkbox bằng code (không phát sự kiện change) → đọc lại sau mỗi lần bấm
  const readSoon = () => requestAnimationFrame(read);
  useEffect(read, [read]);

  const names = new Map(people.map((p) => [p.id, p.full_name]));
  const billable = guests.filter((g) => !g.locked);
  const rows = new Map<string, { self: boolean; guests: string[] }>();
  for (const id of v.picked) rows.set(id, { self: true, guests: [] });
  for (const g of billable) {
    if (!g.invitedBy) continue;
    const r = rows.get(g.invitedBy) ?? { self: false, guests: [] };
    r.guests.push(g.name);
    rows.set(g.invitedBy, r);
    if (!names.has(g.invitedBy) && g.inviterName) names.set(g.invitedBy, g.inviterName);
  }
  const selfPay = billable.filter((g) => !g.invitedBy);
  const payers = [...rows]
    .map(([id, r]) => ({ id, ...r, amount: (r.self ? v.memberFee : 0) + r.guests.length * v.guestFee }))
    .filter((r) => r.amount > 0)
    .sort((a, b) => (names.get(a.id) ?? "").localeCompare(names.get(b.id) ?? "", "vi"));
  const collect = payers.reduce((s, r) => s + r.amount, 0) + selfPay.length * v.guestFee;
  // Quỹ chi toàn bộ chi phí buổi, tiền thu từ người đá / khách về lại quỹ → phần quỹ thực chịu
  const fundShare = v.totalCost - collect;

  const headcount = v.picked.size + guests.length;
  const suggestion =
    v.totalCost > v.fundPaid && headcount > 0 ? Math.ceil((v.totalCost - v.fundPaid) / headcount / 1000) * 1000 : null;
  function applySuggestion() {
    const form = box.current?.closest("form");
    if (!form || suggestion == null) return;
    for (const name of ["member_fee", "guest_fee"]) {
      const el = form.elements.namedItem(name) as HTMLInputElement | null;
      if (el) el.value = String(suggestion);
    }
    read();
  }

  return (
    <ActionForm action={settleMatchFee} className="space-y-3">
      <div ref={box} className="space-y-3" onChange={read} onInput={read} onClick={readSoon}>
        <input type="hidden" name="match_id" value={matchId} />
        <div className="grid grid-cols-2 items-end gap-2">
          <Field label="Tổng chi phí (đ)">
            <Input name="total_cost" type="number" min={recordedCost} step={1000} defaultValue={defaults.totalCost ?? ""} placeholder="Tiền sân, nước…" />
          </Field>
          <Field label="Quỹ trả (đ)">
            <Input name="fund_paid" type="number" min={0} step={1000} defaultValue={defaults.fundPaid || ""} placeholder="0" />
          </Field>
        </div>
        <p className="-mt-1 text-xs text-muted">
          {recordedCost > 0 ? (
            <>
              Đã ghi chi <b>{formatVND(recordedCost)}</b> cho buổi này ở trang Quỹ – đã tính trong tổng chi phí, không cần ghi lại.{" "}
            </>
          ) : null}
          Quỹ trả: phần quỹ dự kiến gánh, dùng để gợi ý phí mỗi người.
        </p>

        <MemberChecklist
          people={people}
          legend="Ai đi đá (phải đóng phí người đá)"
          defaultIds={defaultIds}
          presets={[{ label: `Người đi đá (${goingIds.length})`, ids: goingIds }]}
          hint="Đã tích sẵn người xác nhận tham gia – bỏ tích ai không đến, tích thêm ai đến mà chưa bấm."
        />

        <div className="grid grid-cols-2 items-end gap-2">
          <Field label="Phí mỗi người (đ)">
            <Input name="member_fee" type="number" min={0} step={1000} required defaultValue={defaults.memberFee ?? ""} />
          </Field>
          <Field label="Phí mỗi khách (đ)">
            <Input name="guest_fee" type="number" min={0} step={1000} required defaultValue={defaults.guestFee ?? ""} />
          </Field>
        </div>
        {suggestion != null && (
          <p className="-mt-1 text-xs text-muted">
            Gợi ý: ({formatVND(v.totalCost)} − quỹ {formatVND(v.fundPaid)}) ÷ {headcount} người ≈ <b>{formatVND(suggestion)}</b>/người{" "}
            <button type="button" onClick={applySuggestion} className="font-semibold text-accent underline">
              Dùng gợi ý
            </button>
          </p>
        )}

        {/* AI TRẢ BAO NHIÊU */}
        <div className="rounded-xl bg-canvas p-3 text-sm">
          <p className="mb-2 font-medium">Ai trả bao nhiêu</p>
          {payers.length === 0 && selfPay.length === 0 ? (
            <p className="text-muted">Chưa có ai phải đóng.</p>
          ) : (
            <ul className="space-y-1.5">
              {payers.map((r) => {
                const due = memberDues[r.id];
                const kept = due && due.status !== "unpaid";
                return (
                  <li key={r.id} className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="font-medium">{names.get(r.id) ?? "?"}</span>
                      {r.guests.length > 0 && (
                        <span className="block text-xs text-muted">
                          {r.self ? "Bạn + " : ""}khách: {r.guests.join(", ")}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-right">
                      <b>{formatVND(kept ? due.amount : r.amount)}</b>
                      {kept && (
                        <span className="block">
                          <Badge tone={due.status === "paid" ? "green" : "yellow"}>{due.status === "paid" ? "Đã đóng" : "Chờ xác nhận"} – giữ nguyên</Badge>
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
              {selfPay.map((g) => (
                <li key={g.id} className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="font-medium">{g.name}</span> <span className="text-xs text-muted">(khách tự trả)</span>
                  </span>
                  <b className="shrink-0">{formatVND(v.guestFee)}</b>
                </li>
              ))}
            </ul>
          )}
          {guests.some((g) => g.locked) && (
            <p className="mt-2 text-xs text-muted">
              Khách đã đóng riêng trước đó (không tính lại): {guests.filter((g) => g.locked).map((g) => g.name).join(", ")}.
            </p>
          )}
        </div>

        {/* ĐỐI CHIẾU */}
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted">Quỹ chi (tổng chi phí)</dt>
          <dd className="text-right">{v.totalCost ? formatVND(v.totalCost) : "—"}</dd>
          <dt className="text-muted">Thu về quỹ (người đá + khách)</dt>
          <dd className="text-right">{formatVND(collect)}</dd>
          {v.totalCost > 0 && (
            <>
              <dt className="font-medium">{fundShare >= 0 ? "Quỹ thực trả" : "Quỹ dư thêm"}</dt>
              <dd
                className={cn(
                  "text-right font-semibold",
                  fundShare > v.fundPaid ? "text-brand-red" : "text-success",
                )}
              >
                {formatVND(Math.abs(fundShare))}
                {v.fundPaid > 0 && <span className="font-normal text-muted"> (dự kiến {formatVND(v.fundPaid)})</span>}
              </dd>
            </>
          )}
        </dl>

        <SubmitButton className="w-full">
          <Coins className="size-4" /> {settled ? "Cập nhật" : "Chốt và gửi thông báo thu tiền"}
        </SubmitButton>
        <p className="text-xs text-muted">
          Mỗi thành viên nhận <b>một</b> khoản gồm phí của mình (nếu đi đá) và phí khách mình mời, kèm mã QR. Tổng chi phí được ghi
          vào khoản chi của quỹ (cộng dồn với khoản đã ghi, không trừ 2 lần). Thêm / bớt khách hoặc đổi số tiền thì bấm Cập nhật – khoản đã đóng hoặc đang chờ xác nhận giữ nguyên.
        </p>
      </div>
    </ActionForm>
  );
}
