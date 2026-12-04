export const TZ = "Asia/Ho_Chi_Minh";

export function formatVND(n: number | null | undefined) {
  return new Intl.NumberFormat("vi-VN").format(n ?? 0) + "đ";
}

export function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: TZ,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatDate(iso: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
}

export function formatTime(iso: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatWeekdayDate(iso: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: TZ,
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(iso));
}

/** "2026-12-05T19:30" (giờ VN, từ input datetime-local) → ISO UTC */
export function vnLocalToISO(local: string) {
  return new Date(`${local}:00+07:00`).toISOString();
}

/** Kỳ hiện tại theo giờ VN: "YYYY-MM" */
export function currentPeriod(d = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")!.value;
  const m = parts.find((p) => p.type === "month")!.value;
  return `${y}-${m}`;
}

export function displayName(p: { full_name: string; nickname?: string | null }) {
  return p.nickname ? `${p.full_name} (${p.nickname})` : p.full_name;
}

export function shortName(p: { full_name: string; nickname?: string | null }) {
  if (p.nickname) return p.nickname;
  const parts = p.full_name.trim().split(/\s+/);
  return parts.slice(-2).join(" ");
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (parts.at(-1)?.[0] ?? "?").toUpperCase();
}

/** Bỏ dấu, viết hoa – dùng cho nội dung chuyển khoản */
export function toTransferText(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9 ]/g, "")
    .toUpperCase()
    .trim();
}

/** ISO → "YYYY-MM-DDTHH:mm" theo giờ VN (cho input datetime-local) */
export function isoToVnLocal(iso: string) {
  const d = new Date(new Date(iso).getTime() + 7 * 3600_000);
  return d.toISOString().slice(0, 16);
}

/** Thời điểm cách đây `hours` giờ, dạng ISO (âm = tương lai) */
export function hoursAgoISO(hours: number) {
  return new Date(Date.now() - hours * 3600_000).toISOString();
}

export function isPast(iso: string, plusMinutes = 0) {
  return new Date(iso).getTime() + plusMinutes * 60_000 < Date.now();
}

/** "YYYY-MM-DD" theo giờ VN */
export function vnDateKey(d: Date | string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
}

/** Số ngày lịch (giờ VN) từ hôm nay đến ngày của `iso`: 0 = hôm nay, 1 = ngày mai… */
export function vnDaysUntil(iso: string, now: Date = new Date()) {
  const a = Date.parse(vnDateKey(now) + "T00:00:00Z");
  const b = Date.parse(vnDateKey(iso) + "T00:00:00Z");
  return Math.round((b - a) / 86400_000);
}

/** Mô tả thời gian còn lại đến hạn chót */
export function deadlineLabel(iso: string) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "Đã hết hạn";
  const h = Math.floor(ms / 3600_000);
  if (h < 1) return `Còn ${Math.max(1, Math.floor(ms / 60_000))} phút`;
  if (h < 24) return `Còn ${h} giờ`;
  return `Còn ${Math.floor(h / 24)} ngày ${h % 24 ? `${h % 24} giờ` : ""}`.trim();
}
