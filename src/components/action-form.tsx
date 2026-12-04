"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { Alert, cn } from "@/components/ui";
import type { ActionResult } from "@/lib/action-result";

/**
 * Form gọi server action dạng (prev, formData) => ActionResult,
 * tự hiện lỗi / thông báo thành công ngay dưới form.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  inlineMessage = true,
}: {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  inlineMessage?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state?.ok) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={cn(className)}>
      {children}
      {inlineMessage && state?.error && (
        <div className="mt-2 basis-full">
          <Alert>{state.error}</Alert>
        </div>
      )}
      {inlineMessage && state?.ok && typeof state.ok === "string" && (
        <div className="mt-2 basis-full">
          <Alert tone="green">{state.ok}</Alert>
        </div>
      )}
    </form>
  );
}
