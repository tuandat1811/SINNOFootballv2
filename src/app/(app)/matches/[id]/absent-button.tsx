"use client";
import { useRef } from "react";
import { X } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Button, Textarea } from "@/components/ui";
import { setAttendance } from "./actions";

/**
 * Nút báo vắng. Đội hình đã chốt thì mở popup bắt ghi lý do (gửi kèm thông báo cho admin/đội trưởng),
 * chưa chốt thì báo vắng ngay.
 */
export function AbsentButton({ matchId, locked, label }: { matchId: string; locked: boolean; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null);

  if (!locked) {
    return (
      <ActionForm action={setAttendance}>
        <input type="hidden" name="match_id" value={matchId} />
        <SubmitButton name="status" value="no" variant="secondary" className="w-full">
          {label}
        </SubmitButton>
      </ActionForm>
    );
  }

  return (
    <>
      <Button type="button" variant="secondary" className="w-full" onClick={() => dialog.current?.showModal()}>
        {label}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="absent-title"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-surface p-0 text-fg ring-1 ring-line backdrop:bg-black/60"
      >
        <div className="p-4">
          <div className="mb-2 flex items-start justify-between gap-2">
            <p id="absent-title" className="font-display text-lg font-bold">Báo vắng</p>
            <button type="button" aria-label="Đóng" onClick={() => dialog.current?.close()} className="-m-1 rounded-lg p-1 text-muted hover:bg-canvas">
              <X className="size-5" />
            </button>
          </div>
          <p className="mb-3 text-sm text-muted">
            Đội hình đã chốt. Ghi lý do để admin/đội trưởng biết và sắp xếp lại – bạn sẽ được bỏ khỏi đội hình.
          </p>
          <ActionForm action={setAttendance} className="space-y-3">
            <input type="hidden" name="match_id" value={matchId} />
            <Textarea name="reason" required maxLength={300} placeholder="VD: Bận việc đột xuất, bị ốm…" aria-label="Lý do vắng" autoFocus />
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
                Huỷ
              </Button>
              <SubmitButton name="status" value="no" variant="danger">
                Xác nhận vắng
              </SubmitButton>
            </div>
          </ActionForm>
        </div>
      </dialog>
    </>
  );
}
