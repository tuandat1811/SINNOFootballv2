"use client";
import { useRef, type ReactNode, type RefObject } from "react";
import { CalendarCheck, CalendarX, X } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Button, cn, Textarea } from "@/components/ui";
import { cancelRound, chooseProposal } from "./actions";

export type DecisionOption = { id: string; label: string; sub: string | null; votes: number };

/**
 * Sau hạn chót: admin/đội trưởng chốt một khung giờ thành buổi đá, hoặc huỷ lịch đá (bắt buộc ghi lý do).
 * Cả hai đều gửi thông báo cho thành viên.
 */
export function RoundDecision({ roundId, title, options }: { roundId: string; title: string; options: DecisionOption[] }) {
  const chooseRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLDialogElement>(null);
  const sorted = [...options].sort((a, b) => b.votes - a.votes);

  return (
    <div className="mt-3 border-t border-line pt-3">
      <p className="mb-2 text-sm text-muted">Đã hết hạn vote – chốt lịch hoặc huỷ để báo cho mọi người.</p>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" disabled={sorted.length === 0} onClick={() => chooseRef.current?.showModal()}>
          <CalendarCheck className="size-4" /> Chốt lịch đá
        </Button>
        <Button type="button" variant="danger" onClick={() => cancelRef.current?.showModal()}>
          <CalendarX className="size-4" /> Huỷ lịch đá
        </Button>
      </div>

      {sorted.length > 0 && (
        <Popup dialogRef={chooseRef} id={`choose-${roundId}`} title="Chốt lịch đá">
          <p className="mb-3 text-sm text-muted">Chọn khung giờ cho “{title}”. Mọi người sẽ nhận được thông báo.</p>
          <ActionForm action={chooseProposal} className="space-y-3">
            <fieldset className="space-y-1.5">
              <legend className="sr-only">Khung giờ</legend>
              {sorted.map((o, i) => (
                <label
                  key={o.id}
                  className="flex cursor-pointer items-start gap-2.5 rounded-xl p-2.5 ring-1 ring-line has-[:checked]:bg-canvas has-[:checked]:ring-2 has-[:checked]:ring-accent"
                >
                  <input type="radio" name="proposal_id" value={o.id} defaultChecked={i === 0} required className="mt-1 accent-[var(--color-accent)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">{o.label}</span>
                    {o.sub && <span className="block break-words text-xs text-muted">{o.sub}</span>}
                  </span>
                  <span className={cn("shrink-0 text-sm", i === 0 && o.votes > 0 ? "font-semibold text-accent" : "text-muted")}>
                    {o.votes} vote
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="secondary" onClick={() => chooseRef.current?.close()}>
                Đóng
              </Button>
              <SubmitButton>Chốt lịch</SubmitButton>
            </div>
          </ActionForm>
        </Popup>
      )}

      <Popup dialogRef={cancelRef} id={`cancel-${roundId}`} title="Huỷ lịch đá">
        <p className="mb-3 text-sm text-muted">Mọi người sẽ nhận được thông báo huỷ lịch “{title}” kèm lý do.</p>
        <ActionForm action={cancelRound} className="space-y-3">
          <input type="hidden" name="round_id" value={roundId} />
          <Textarea name="reason" required maxLength={300} placeholder="VD: Không đủ người, sân kín lịch…" aria-label="Lý do huỷ" />
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" onClick={() => cancelRef.current?.close()}>
              Đóng
            </Button>
            <SubmitButton variant="danger">Xác nhận huỷ</SubmitButton>
          </div>
        </ActionForm>
      </Popup>
    </div>
  );
}

function Popup({
  dialogRef,
  id,
  title,
  children,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={id}
      onClick={(e) => e.target === dialogRef.current && dialogRef.current?.close()}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-surface p-0 text-fg ring-1 ring-line backdrop:bg-black/60"
    >
      <div className="p-4">
        <div className="mb-2 flex items-start justify-between gap-2">
          <p id={id} className="font-display text-lg font-bold">
            {title}
          </p>
          <button type="button" aria-label="Đóng" onClick={() => dialogRef.current?.close()} className="-m-1 rounded-lg p-1 text-muted hover:bg-canvas">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
