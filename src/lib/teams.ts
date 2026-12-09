import type { Position, TeamSlot, Teams } from "@/lib/types";

export interface Player {
  kind: "m" | "g";
  id: string;
  name: string;
  position: Position | null;
  skill: number;
  avatar_url?: string | null;
  guestOf?: string | null;
}

export const slotKey = (p: { kind: string; id: string }) => `${p.kind}:${p.id}`;

/**
 * Chia 2 đội cân bằng:
 * 1. Thủ môn chia đều 2 bên (nếu có).
 * 2. Những người còn lại xếp theo trình độ (có chút ngẫu nhiên để mỗi lần bấm ra kết quả khác),
 *    lần lượt cho vào đội đang có tổng điểm thấp hơn, đảm bảo số người chênh lệch tối đa 1.
 * 3. Thử hoán đổi từng cặp để giảm chênh lệch tổng điểm.
 */
export function autoSplit(players: Player[], randomness = 0.6): Teams {
  const shuffled = [...players].sort(() => Math.random() - 0.5);
  const gks = shuffled.filter((p) => p.position === "GK").sort((a, b) => b.skill - a.skill);
  const rest = shuffled
    .filter((p) => p.position !== "GK")
    .map((p) => ({ p, k: p.skill + Math.random() * randomness }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.p);

  const A: Player[] = [];
  const B: Player[] = [];
  const sum = (t: Player[]) => t.reduce((s, p) => s + p.skill, 0);
  const total = players.length;
  const maxSize = Math.ceil(total / 2);

  gks.forEach((g, i) => (i % 2 === 0 ? A : B).push(g));
  for (const p of rest) {
    if (A.length >= maxSize) B.push(p);
    else if (B.length >= maxSize) A.push(p);
    else if (sum(A) < sum(B) || (sum(A) === sum(B) && A.length <= B.length)) A.push(p);
    else B.push(p);
  }

  // Tối ưu bằng hoán đổi (giữ thủ môn đứng yên, cùng vị trí ưu tiên)
  for (let iter = 0; iter < 50; iter++) {
    const diff = sum(A) - sum(B);
    let best: [number, number] | null = null;
    let bestDiff = Math.abs(diff);
    for (let i = 0; i < A.length; i++) {
      if (A[i].position === "GK") continue;
      for (let j = 0; j < B.length; j++) {
        if (B[j].position === "GK") continue;
        const nd = Math.abs(diff - 2 * (A[i].skill - B[j].skill));
        if (nd < bestDiff) {
          bestDiff = nd;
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
