import type { Position, TeamSlot, Teams } from "@/lib/types";

export interface Player {
  kind: "m" | "g";
  id: string;
  name: string;
  position: Position | null;
  /** Vị trí phụ do admin đặt – chỉ có khi người xem là admin/đội trưởng */
  secondary?: Position[] | null;
  skill: number;
  avatar_url?: string | null;
  guestOf?: string | null;
}

export const slotKey = (p: { kind: string; id: string }) => `${p.kind}:${p.id}`;

/** Vị trí phụ thực sự (bỏ trùng vị trí chính). Admin không đặt → rỗng, chỉ dùng vị trí chính. */
export const secondaryOf = (p: Player): Position[] => (p.secondary ?? []).filter((x) => x !== p.position);

const LINES = ["DF", "MF", "FW"] as const;
/** Trọng số chênh lệch đội hình so với chênh lệch điểm (1 người lệch tuyến ≈ nửa sao) */
const LINE_WEIGHT = 0.5;

/** Mức "phủ" tuyến L của một đội: vị trí chính tính 1, vị trí phụ tính 0,5 */
function coverage(team: Player[], line: Position) {
  return team.reduce((s, p) => s + (p.position === line ? 1 : secondaryOf(p).includes(line) ? 0.5 : 0), 0);
}

/**
 * Chia 2 đội cân bằng:
 * 1. Thủ môn chia đều 2 bên. Thiếu thủ môn chính thì lấy người có vị trí phụ GK bắt cho đủ mỗi đội 1 người.
 * 2. Những người còn lại xếp theo trình độ (có chút ngẫu nhiên để mỗi lần bấm ra kết quả khác),
 *    lần lượt cho vào đội đang có tổng điểm thấp hơn, đảm bảo số người chênh lệch tối đa 1.
 * 3. Thử hoán đổi từng cặp (trừ thủ môn) để giảm chênh lệch tổng điểm và chênh lệch các tuyến
 *    hậu vệ / tiền vệ / tiền đạo – tính cả vị trí phụ. Không có vị trí phụ thì chỉ xét vị trí chính.
 */
export function autoSplit(players: Player[], randomness = 0.6): Teams {
  const shuffled = [...players].sort(() => Math.random() - 0.5);
  const keepers = shuffled.filter((p) => p.position === "GK").sort((a, b) => b.skill - a.skill);
  if (keepers.length < 2) {
    const backups = shuffled.filter((p) => p.position !== "GK" && secondaryOf(p).includes("GK"));
    keepers.push(...backups.slice(0, 2 - keepers.length));
  }
  const isKeeper = new Set(keepers);
  const rest = shuffled
    .filter((p) => !isKeeper.has(p))
    .map((p) => ({ p, k: p.skill + Math.random() * randomness }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.p);

  const A: Player[] = [];
  const B: Player[] = [];
  const sum = (t: Player[]) => t.reduce((s, p) => s + p.skill, 0);
  const maxSize = Math.ceil(players.length / 2);

  keepers.forEach((g, i) => (i % 2 === 0 ? A : B).push(g));
  for (const p of rest) {
    if (A.length >= maxSize) B.push(p);
    else if (B.length >= maxSize) A.push(p);
    else if (sum(A) < sum(B) || (sum(A) === sum(B) && A.length <= B.length)) A.push(p);
    else B.push(p);
  }

  const cost = () =>
    Math.abs(sum(A) - sum(B)) + LINE_WEIGHT * LINES.reduce((s, l) => s + Math.abs(coverage(A, l) - coverage(B, l)), 0);

  // Tối ưu bằng hoán đổi (giữ thủ môn đứng yên)
  for (let iter = 0; iter < 50; iter++) {
    let best: [number, number] | null = null;
    let bestCost = cost() - 1e-9;
    for (let i = 0; i < A.length; i++) {
      if (isKeeper.has(A[i])) continue;
      for (let j = 0; j < B.length; j++) {
        if (isKeeper.has(B[j])) continue;
        [A[i], B[j]] = [B[j], A[i]];
        const c = cost();
        [A[i], B[j]] = [B[j], A[i]];
        if (c < bestCost) {
          bestCost = c;
          best = [i, j];
        }
      }
    }
    if (!best) break;
    const [i, j] = best;
    [A[i], B[j]] = [B[j], A[i]];
  }

  const toSlots = (t: Player[]): TeamSlot[] => t.map((p) => ({ kind: p.kind, id: p.id }));
  return { a: toSlots(A), b: toSlots(B) };
}

export const TEAM_META = {
  a: { name: "Đội Đỏ", color: "bg-brand-red", text: "text-brand-red", ring: "ring-brand-red" },
  b: { name: "Đội Vàng", color: "bg-brand-yellow", text: "text-brand-ink", ring: "ring-brand-yellow" },
} as const;
