export type Role = "admin" | "captain" | "member";
export type Status = "pending" | "active" | "rejected" | "inactive";
export type Position = "GK" | "DF" | "MF" | "FW";

export interface Profile {
  id: string;
  full_name: string;
  nickname: string | null;
  phone: string | null;
  avatar_url: string | null;
  position: Position | null;
  shirt_number: number | null;
  role: Role;
  status: Status;
  is_core: boolean;
  /** Ngừng hoạt động: vẫn dùng app nhưng không nhận nhắc nhở / thông báo chung (migration 0014) */
  is_dormant: boolean;
  created_at: string;
}

/**
 * Các cột của profiles mà người dùng đăng nhập được đọc (migration 0006).
 * Không dùng select("*"): cột skill đã bị chặn nên "*" sẽ lỗi permission denied.
 * Điểm trình độ lấy qua getSkills(), vị trí phụ qua getSecondaryPositions() trong @/lib/skills
 * (cột secondary_positions cũng bị chặn đọc trực tiếp từ migration 0012).
 */
export const PROFILE_COLUMNS =
  "id, full_name, nickname, phone, avatar_url, position, shirt_number, role, status, is_core, is_dormant, created_at";

/** Điểm trình độ mặc định (thang 1–5 sao) */
export const DEFAULT_SKILL = 3;

export interface Proposal {
  id: string;
  starts_at: string;
  duration_minutes: number;
  location: string | null;
  note: string | null;
  status: "open" | "chosen" | "closed";
  round_id: string | null;
  created_by: string | null;
  created_at: string;
}

export interface TeamSlot {
  kind: "m" | "g";
  id: string;
}

export interface Teams {
  a: TeamSlot[];
  b: TeamSlot[];
}

export interface Match {
  id: string;
  starts_at: string;
  duration_minutes: number;
  location: string | null;
  note: string | null;
  status: "scheduled" | "cancelled";
  guest_fee: number | null; // null = chưa chốt phí khách
  member_fee?: number | null; // tiền mỗi người đi đá, null = chưa chốt (migration 0013)
  fee_reminded?: boolean;
  total_cost?: number | null; // tổng chi phí buổi – để gợi ý / đối chiếu (migration 0015)
  fund_paid?: number; // phần quỹ trả, ghi thành khoản chi fund_expense_id
  fund_expense_id?: string | null;
  teams: Teams | null;
  teams_locked: boolean;
  proposal_id: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Guest {
  id: string;
  match_id: string;
  name: string;
  invited_by: string | null;
  position: Position | null;
  skill: number;
}

export interface Due {
  id: string;
  code: number;
  kind: "monthly" | "guest" | "other" | "fund" | "match";
  member_id: string | null;
  collection_id: string | null;
  guest_id: string | null;
  guest_name: string | null;
  match_id: string | null;
  period: string | null;
  title: string;
  amount: number;
  status: "unpaid" | "pending" | "paid";
  reported_at: string | null;
  paid_at: string | null;
  confirmed_by: string | null;
  created_at: string;
}

export interface FundCollection {
  id: string;
  title: string;
  amount: number;
  deadline: string | null; // null = không có hạn, không nhắc (migration 0016)
  reminded_1d: boolean;
  reminded_overdue: boolean;
  created_by: string | null;
  created_at: string;
}

export interface Expense {
  id: string;
  spent_on: string;
  title: string;
  amount: number;
  match_id: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Settings {
  monthly_fee: number;
  guest_fee: number;
  qr_image_url: string | null;
  bank_bin: string | null;
  bank_account: string | null;
  account_name: string | null;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string | null;
  url: string | null;
  read_at: string | null;
  created_at: string;
}

export const POSITIONS: { value: Position; label: string }[] = [
  { value: "GK", label: "Thủ môn" },
  { value: "DF", label: "Hậu vệ" },
  { value: "MF", label: "Tiền vệ" },
  { value: "FW", label: "Tiền đạo" },
];

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  captain: "Đội trưởng",
  member: "Thành viên",
};

export interface VoteRound {
  id: string;
  title: string;
  deadline: string;
  reminded_2d: boolean;
  reminded_1d: boolean;
  cancelled_at: string | null;
  cancel_reason: string | null;
  created_by: string | null;
  created_at: string;
}
