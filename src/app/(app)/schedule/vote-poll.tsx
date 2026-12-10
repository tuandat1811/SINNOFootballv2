"use client";
import { useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Ban, Check, ChevronDown, Plus, Trash2 } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Avatar, cn, Input } from "@/components/ui";
import { chooseProposal, createProposal, deleteProposal, toggleSkip, toggleVote } from "./actions";

export type PollPerson = { id: string; name: string; avatar: string | null };
export type PollOption = {
  id: string;
  label: string;
  sub: string | null;
  confirmText: string;
  voters: PollPerson[];
  canDelete: boolean;
};

const SHOWN = 3;

/**
 * Một đợt vote dạng poll: mỗi khung giờ là một dòng có thanh tỉ lệ, chạm để chọn / bỏ chọn,
 * chạm vào avatar để xem ai đã vote. Thêm dòng "Không đá được" nếu là đợt vote.
 */
export function VotePoll({
  options,
  meId,
  mod,
  locked,
  roundId,
  skippers,
}: {
  options: PollOption[];
  meId: string;
  mod: boolean;
  locked: boolean;
  /** có roundId thì hiện dòng "Không đá được" */
  roundId?: string;
  skippers?: PollPerson[];
}) {
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const toggleOpen = (id: string) => setOpenId((cur) => (cur === id ? null : id));

  const responders = new Set([...options.flatMap((o) => o.voters.map((v) => v.id)), ...(skippers ?? []).map((s) => s.id)]);
  const base = Math.max(1, responders.size);
  const sorted = [...options].sort((a, b) => b.voters.length - a.voters.length);
  const top = sorted[0]?.voters.length ?? 0;
  const visible = showAll ? sorted : sorted.slice(0, SHOWN);
  const hidden = sorted.length - visible.length;
  const skipped = !!skippers?.some((s) => s.id === meId);

  return (
    <div className="space-y-1">
      {visible.map((o) => {
        const voted = o.voters.some((v) => v.id === meId);
        return (
          <Row
            key={o.id}
            open={openId === o.id}
            onToggleOpen={() => toggleOpen(o.id)}
            voters={o.voters}
            pct={(o.voters.length / base) * 100}
            leading={top > 0 && o.voters.length === top}
            panel={
              (mod || o.canDelete) && (
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  {!locked && o.canDelete && (
                    <ActionForm action={deleteProposal} inlineSuccess={false}>
                      <input type="hidden" name="proposal_id" value={o.id} />
                      <SubmitButton size="sm" variant="ghost" confirm="Xoá khung giờ này?">
                        <Trash2 className="size-4" /> Xoá
                      </SubmitButton>
                    </ActionForm>
                  )}
                  {mod && (
                    <ActionForm action={chooseProposal} inlineSuccess={false}>
                      <input type="hidden" name="proposal_id" value={o.id} />
                      <SubmitButton size="sm" confirm={o.confirmText}>
                        Chốt lịch này
                      </SubmitButton>
                    </ActionForm>
                  )}
                </div>
              )
            }
          >
            <ActionForm action={toggleVote} inlineSuccess={false} className="min-w-0 flex-1">
              <input type="hidden" name="proposal_id" value={o.id} />
              <input type="hidden" name="voted" value={voted ? "1" : "0"} />
              <ChoiceButton checked={voted} disabled={locked} label={o.label} sub={o.sub} pct={(o.voters.length / base) * 100} />
            </ActionForm>
          </Row>
        );
      })}

      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="flex w-full items-center gap-1 rounded-xl px-2 py-2 text-sm font-medium text-muted hover:bg-canvas"
        >
          <ChevronDown className="size-4" /> {hidden} lựa chọn khác
        </button>
      )}
      {showAll && sorted.length > SHOWN && (
        <button
          type="button"
          onClick={() => setShowAll(false)}
          className="flex w-full items-center gap-1 rounded-xl px-2 py-2 text-sm font-medium text-muted hover:bg-canvas"
        >
          <ChevronDown className="size-4 rotate-180" /> Thu gọn
        </button>
      )}

      {/* Thêm khung giờ ngay trong đợt (thay cho đề xuất lẻ không thuộc đợt nào) */}
      {roundId && !locked && <AddOption roundId={roundId} />}

      {roundId && skippers && (
        <div className="border-t border-dashed border-line pt-1">
          <Row
            open={openId === "skip"}
            onToggleOpen={() => toggleOpen("skip")}
            voters={skippers}
            pct={(skippers.length / base) * 100}
            muted
          >
            <ActionForm action={toggleSkip} inlineSuccess={false} className="min-w-0 flex-1">
              <input type="hidden" name="round_id" value={roundId} />
              <input type="hidden" name="skipped" value={skipped ? "1" : "0"} />
              <ChoiceButton
                checked={skipped}
                disabled={locked}
                label="Không đá được đợt này"
                sub={skipped ? null : "Chọn mục này sẽ bỏ các khung giờ bạn đã vote"}
                pct={(skippers.length / base) * 100}
                icon={<Ban className="size-3.5" />}
                muted
              />
            </ActionForm>
          </Row>
        </div>
      )}
    </div>
  );
}

function Row({
  children,
  open,
  onToggleOpen,
  voters,
  pct,
  leading,
  muted,
  panel,
}: {
  children: ReactNode;
  open: boolean;
  onToggleOpen: () => void;
  voters: PollPerson[];
  pct: number;
  leading?: boolean;
  muted?: boolean;
  panel?: ReactNode;
}) {
  return (
    <div className={cn("rounded-xl", open && "bg-canvas pb-3")}>
      <div className="flex items-center gap-1">
        {children}
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={open}
          aria-label={`${voters.length} người đã chọn – xem danh sách`}
          className="flex shrink-0 items-center gap-1 rounded-full py-1 pl-1 pr-1.5 hover:bg-canvas"
        >
          {voters.length === 0 ? (
            <span className="px-1 text-xs text-muted">0</span>
          ) : (
            <>
              <span className="flex -space-x-2">
                {voters.slice(0, 2).map((v) => (
                  <Avatar key={v.id} name={v.name} url={v.avatar} size={24} />
                ))}
              </span>
              {voters.length > 2 && (
                <span className="rounded-full bg-fg/80 px-1.5 py-0.5 text-[11px] font-semibold text-surface">+{voters.length - 2}</span>
              )}
            </>
          )}
        </button>
      </div>
      {open && (
        <div className="px-3">
          <p className="mb-1.5 text-xs font-semibold text-muted">
            {voters.length} người · {Math.round(pct)}%{leading && !muted ? " · dẫn đầu" : ""}
          </p>
          {voters.length === 0 ? (
            <p className="text-sm text-muted">Chưa có ai chọn.</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {voters.map((v) => (
                <li key={v.id} className="flex items-center gap-1.5 rounded-full bg-surface py-0.5 pl-0.5 pr-2.5 text-sm ring-1 ring-line">
                  <Avatar name={v.name} url={v.avatar} size={22} />
                  {v.name}
                </li>
              ))}
            </ul>
          )}
          {panel}
        </div>
      )}
    </div>
  );
}

function ChoiceButton({
  checked,
  disabled,
  label,
  sub,
  pct,
  icon,
  muted,
}: {
  checked: boolean;
  disabled: boolean;
  label: string;
  sub: string | null;
  pct: number;
  icon?: ReactNode;
  muted?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      aria-pressed={checked}
      className={cn(
        "flex w-full items-start gap-2.5 rounded-xl px-2 py-2 text-left transition",
        !disabled && "hover:bg-canvas",
        pending && "opacity-60",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ring-2",
          checked ? "bg-accent text-white ring-accent" : "text-muted ring-line",
        )}
      >
        {checked ? <Check className="size-3.5" strokeWidth={3} /> : icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block font-semibold leading-snug", muted && "font-medium text-muted")}>{label}</span>
        {sub && <span className="block truncate text-xs text-muted">{sub}</span>}
        <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-line">
          <span
            className={cn("block h-full rounded-full transition-all", muted ? "bg-muted" : "bg-accent")}
            style={{ width: `${Math.min(100, pct)}%` }}
          />
        </span>
      </span>
    </button>
  );
}

/** "+ Thêm lựa chọn": ai cũng thêm được khung giờ vào đợt đang mở */
function AddOption({ roundId }: { roundId: string }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-1.5 rounded-xl px-2 py-2 text-sm font-medium text-accent hover:bg-canvas"
      >
        <Plus className="size-4" /> Thêm lựa chọn
      </button>
    );
  }
  return (
    <ActionForm action={createProposal} resetOnSuccess className="space-y-2 rounded-xl bg-canvas p-2">
      <input type="hidden" name="round_id" value={roundId} />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Input name="starts_at" type="datetime-local" required aria-label="Ngày giờ bắt đầu" />
        <Input name="location" placeholder="Sân (không bắt buộc)" aria-label="Sân" />
      </div>
      <div className="flex gap-2">
        <SubmitButton size="sm" className="flex-1">
          <Plus className="size-4" /> Thêm khung giờ
        </SubmitButton>
        <button type="button" onClick={() => setOpen(false)} className="rounded-xl px-3 text-sm text-muted hover:bg-surface">
          Đóng
        </button>
      </div>
    </ActionForm>
  );
}
