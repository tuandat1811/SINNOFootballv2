"use client";
import { Button } from "@/components/ui";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-sm px-5 py-16 text-center">
      <p className="font-display text-2xl font-bold text-brand-red">Có lỗi xảy ra</p>
      <p className="mt-2 text-sm text-muted">{error.message || "Vui lòng thử lại."}</p>
      <Button className="mt-6" onClick={reset}>Thử lại</Button>
    </div>
  );
}
