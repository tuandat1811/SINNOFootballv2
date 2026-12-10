"use client";
import { useRef } from "react";

type Person = { id: string; full_name: string; is_core: boolean; dormant?: boolean; is_dormant?: boolean };

/**
 * Danh sách checkbox chọn người phải đóng (name="member_ids"), kèm nút chọn nhanh.
 * Checkbox không điều khiển bằng state để form reset sau khi lưu vẫn trả về mặc định.
 */
export function MemberChecklist({
  people,
  legend,
  defaultCore = false,
  defaultIds,
  presets = [],
  hint,
}: {
  people: Person[];
  legend: string;
  /** true: chọn sẵn thành viên chính thức */
  defaultCore?: boolean;
  /** Chọn sẵn những người này (ưu tiên hơn defaultCore) */
  defaultIds?: string[];
  /** Nút chọn nhanh thêm, vd. "Người đi đá" */
  presets?: { label: string; ids: string[] }[];
  hint?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const pick = (fn: (core: boolean, id: string) => boolean) =>
    box.current?.querySelectorAll<HTMLInputElement>("input[type=checkbox]").forEach((el) => {
      el.checked = fn(el.dataset.core === "1", el.value);
    });
  const preset = defaultIds ? new Set(defaultIds) : null;
  const isDormant = (p: Person) => !!(p.dormant ?? p.is_dormant);
  const btn = "rounded-full bg-canvas px-2.5 py-1 text-xs font-medium hover:bg-line";

  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {presets.map((p) => (
          <button key={p.label} type="button" className={btn} onClick={() => pick((_, id) => p.ids.includes(id))}>
            {p.label}
          </button>
        ))}
        <button type="button" className={btn} onClick={() => pick((core) => core)}>Thành viên chính thức</button>
        <button type="button" className={btn} onClick={() => pick(() => true)}>Tất cả</button>
        <button type="button" className={btn} onClick={() => pick(() => false)}>Bỏ chọn</button>
      </div>
      <div ref={box} className="grid max-h-64 grid-cols-1 gap-1 overflow-y-auto rounded-xl bg-canvas p-2 sm:grid-cols-2">
        {people.map((p) => (
          <label key={p.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface">
            <input
              type="checkbox"
              name="member_ids"
              value={p.id}
              data-core={p.is_core && !isDormant(p) ? "1" : "0"}
              defaultChecked={preset ? preset.has(p.id) : defaultCore && p.is_core && !isDormant(p)}
              className="size-4 accent-brand-red"
            />
            <span className="truncate">{p.full_name}</span>
            {isDormant(p) ? (
              <span className="text-xs text-muted">ngừng hoạt động</span>
            ) : (
              !p.is_core && <span className="text-xs text-muted">vãng lai</span>
            )}
          </label>
        ))}
      </div>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </fieldset>
  );
}
