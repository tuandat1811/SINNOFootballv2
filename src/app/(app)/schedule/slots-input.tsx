"use client";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Input } from "@/components/ui";

/** Nhập nhiều khung giờ một lúc khi mở đợt vote (name="slots"). */
export function SlotsInput() {
  const [rows, setRows] = useState([0]);
  const [next, setNext] = useState(1);
  return (
    <div>
      <span className="mb-1 block text-sm font-medium">Các khung giờ để vote</span>
      <div className="space-y-2">
        {rows.map((key, i) => (
          <div key={key} className="flex items-center gap-2">
            <Input name="slots" type="datetime-local" aria-label={`Khung giờ ${i + 1}`} />
            {rows.length > 1 && (
              <button
                type="button"
                onClick={() => setRows((r) => r.filter((k) => k !== key))}
                className="rounded-full p-2 text-muted hover:bg-canvas"
                aria-label="Bỏ khung giờ này"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          setRows((r) => [...r, next]);
          setNext((n) => n + 1);
        }}
        className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-accent"
      >
        <Plus className="size-4" /> Thêm khung giờ
      </button>
      <p className="mt-1 text-xs text-muted">Để trống nếu muốn mọi người tự đề xuất. Có thể thêm khung giờ sau.</p>
    </div>
  );
}
