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
