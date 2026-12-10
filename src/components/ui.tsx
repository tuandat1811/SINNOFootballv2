import type { ComponentProps, ReactNode } from "react";
import Image from "next/image";
import { Star } from "lucide-react";
import { initials } from "@/lib/format";

export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger" | "navy";

export const buttonClass = (variant: Variant = "primary", size: "sm" | "md" = "md") =>
  cn(
    "inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none",
    size === "md" ? "h-11 px-4 text-[15px]" : "h-9 px-3 text-sm",
    variant === "primary" && "bg-brand-red text-white hover:bg-brand-red-dark",
    variant === "navy" && "bg-brand-navy text-white hover:bg-brand-navy-dark",
    variant === "secondary" && "bg-surface text-fg ring-1 ring-line hover:bg-canvas",
    variant === "ghost" && "text-accent hover:bg-canvas",
    variant === "danger" && "bg-surface text-brand-red ring-1 ring-brand-red/30 hover:bg-brand-red/5",
  );

export function Button({
  variant,
  size,
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: "sm" | "md" }) {
  return <button className={cn(buttonClass(variant, size), className)} {...props} />;
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-line", className)} {...props} />;
}

export function PageTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <h1 className="font-display text-2xl font-bold tracking-tight text-fg">{children}</h1>
      {action}
    </div>
  );
}

export function SectionTitle({ children, action, id }: { children: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div id={id} className="mb-2 mt-6 flex scroll-mt-20 items-center justify-between">
      <h2 className="font-display text-sm font-bold uppercase tracking-wider text-muted">{children}</h2>
      {action}
    </div>
  );
}

export function Badge({ tone = "gray", children }: { tone?: "gray" | "red" | "yellow" | "navy" | "green"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold",
        tone === "gray" && "bg-canvas text-muted",
        tone === "red" && "bg-brand-red/10 text-brand-red dark:bg-brand-red/20 dark:text-red-300",
        tone === "yellow" && "bg-brand-yellow/40 text-brand-ink dark:bg-brand-yellow/15 dark:text-brand-yellow",
        tone === "navy" && "bg-accent/10 text-accent",
        tone === "green" && "bg-success-soft text-success",
      )}
    >
      {children}
    </span>
  );
}

export function Avatar({ name, url, size = 40 }: { name: string; url?: string | null; size?: number }) {
  if (url) {
    return (
      <Image
        src={url}
        alt={name}
        width={size}
        height={size}
        className="shrink-0 rounded-full object-cover ring-2 ring-surface"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-brand-navy font-display font-bold text-white ring-2 ring-surface"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {initials(name)}
    </span>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-fg">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "block w-full rounded-xl border-0 bg-surface px-3 py-2.5 text-fg ring-1 ring-line placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-accent";

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className={cn(inputClass, props.className)} />;
}

export function Select(props: ComponentProps<"select">) {
  // React chỉ đặt option mặc định của <select> lúc mount, không cập nhật khi defaultValue đổi.
  // Mà sau khi server action chạy xong, React tự reset form về option mặc định → hiện lại giá trị cũ
  // (vd. vừa đổi vai trò sang Đội trưởng, bấm Lưu lại nhảy về Thành viên). Đổi key để mount lại theo giá trị mới.
  const key = props.defaultValue === undefined ? undefined : String(props.defaultValue);
  return <select key={key} {...props} className={cn(inputClass, "appearance-auto", props.className)} />;
}

export function Textarea(props: ComponentProps<"textarea">) {
  return <textarea rows={3} {...props} className={cn(inputClass, props.className)} />;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line bg-surface/50 px-4 py-6 text-center text-sm text-muted">{children}</p>;
}

export function Alert({ tone = "red", children }: { tone?: "red" | "green" | "yellow"; children: ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-xl px-3 py-2 text-sm",
        tone === "red" && "bg-brand-red/10 text-brand-red dark:bg-brand-red/20 dark:text-red-300",
        tone === "green" && "bg-success-soft text-success",
        tone === "yellow" && "bg-brand-yellow/30 text-brand-ink dark:bg-brand-yellow/10 dark:text-brand-yellow",
      )}
    >
      {children}
    </div>
  );
}

export function PositionBadge({ position, secondary = false }: { position: string | null; secondary?: boolean }) {
  if (!position) return null;
  return (
    <span
      title={secondary ? "Vị trí phụ" : undefined}
      className={cn(
        "inline-flex h-5 min-w-8 items-center justify-center rounded-md px-1 font-display text-[11px] font-bold",
        secondary ? "text-accent ring-1 ring-inset ring-accent/40" : "bg-brand-navy text-white",
      )}
    >
      {position}
    </span>
  );
}

/** Vị trí chính (nền đậm) + các vị trí phụ (viền), bỏ vị trí phụ trùng vị trí chính */
export function PositionBadges({ position, secondary }: { position: string | null; secondary?: string[] | null }) {
  return (
    <>
      <PositionBadge position={position} />
      {(secondary ?? []).filter((p) => p !== position).map((p) => (
        <PositionBadge key={p} position={p} secondary />
      ))}
    </>
  );
}

export function Logo({ size = 36 }: { size?: number }) {
  return <Image src="/brand/logo-mark.png" alt="SINNO" width={size} height={size} priority />;
}

/**
 * Bố cục 2 cột từ màn hình lớn (≥1024px): <Columns><Main>…</Main><Side>…</Side></Columns>.
 * Điện thoại/tablet: xếp dọc, cột phụ nằm dưới.
 */
export function Columns({ children, even = false }: { children: ReactNode; even?: boolean }) {
  return (
    <div className={cn("lg:grid lg:items-start lg:gap-8", even ? "lg:grid-cols-2" : "lg:grid-cols-[minmax(0,1fr)_24rem]")}>
      {children}
    </div>
  );
}

export function Main({ children }: { children: ReactNode }) {
  return <div className="min-w-0 lg:[&>*:first-child]:mt-0">{children}</div>;
}

export function Side({ children }: { children: ReactNode }) {
  return <aside className="min-w-0 lg:[&>*:first-child]:mt-0">{children}</aside>;
}

/** Giới hạn bề rộng cho trang đọc/biểu mẫu đơn giản */
export function Narrow({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-xl">{children}</div>;
}

/** Điểm trình độ dạng sao (1–5). */
export function Stars({ value, className }: { value: number; className?: string }) {
  const n = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span className={cn("inline-flex items-center gap-px", className)} role="img" aria-label={`${n}/5 sao`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn("size-3.5", i <= n ? "fill-brand-yellow text-brand-yellow" : "text-line")} />
      ))}
    </span>
  );
}

/**
 * Chọn điểm 1–5 sao trong form (name gửi đi là số 1–5).
 * Radio thuần + CSS: không cần state, nên form.reset() và defaultValue đổi sau khi lưu đều đúng.
 * Sao xếp ngược (5→1) với flex-row-reverse để "~ label" tô sáng các sao nằm bên trái sao được chọn.
 * Radio nằm trong label (không dùng id) nên nhiều ô chọn sao trên cùng trang không lẫn nhau.
 */
export function StarInput({
  name,
  defaultValue,
  label = "Trình độ",
  hint,
}: {
  name: string;
  defaultValue: number;
  label?: string;
  hint?: string;
}) {
  // Không đặt trong <Field>: Field là <label>, lồng label sẽ khiến bấm vào tiêu đề tự chọn 5 sao
  return (
    <fieldset>
      <legend className="mb-1 block text-sm font-medium text-fg">{label}</legend>
      <div
        className={cn(
          "inline-flex h-11 flex-row-reverse items-center justify-end gap-0.5",
          "[&>label]:cursor-pointer [&>label]:rounded [&>label]:p-0.5 [&>label]:text-line [&>label]:transition-colors",
          "[&>label:has(input:checked)]:text-brand-yellow [&>label:has(input:checked)~label]:text-brand-yellow",
          "[&:hover>label]:!text-line [&>label:hover]:!text-brand-yellow [&>label:hover~label]:!text-brand-yellow",
          "[&>label:has(input:focus-visible)]:ring-2 [&>label:has(input:focus-visible)]:ring-accent",
        )}
      >
        {[5, 4, 3, 2, 1].map((i) => (
          <label key={i} title={`${i} sao`}>
            <input type="radio" name={name} value={i} defaultChecked={i === defaultValue} className="sr-only" />
            <Star className="size-7 fill-current" aria-hidden />
            <span className="sr-only">{i} sao</span>
          </label>
        ))}
      </div>
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </fieldset>
  );
}
