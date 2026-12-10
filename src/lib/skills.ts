import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Position } from "@/lib/types";

/**
 * Điểm trình độ theo id thành viên, qua hàm get_skills() (migration 0006):
 * admin/đội trưởng nhận điểm của mọi người, người khác chỉ nhận điểm của chính mình.
 * Cache theo request. Lỗi (vd. chưa chạy migration) → Map rỗng, nơi dùng tự lấy DEFAULT_SKILL.
 */
export const getSkills = cache(async (): Promise<Map<string, number>> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_skills");
  if (error) {
    console.error("get_skills failed", error.message);
    return new Map();
  }
  return new Map(((data ?? []) as { id: string; skill: number }[]).map((r) => [r.id, r.skill]));
});

/**
 * Vị trí phụ theo id thành viên, qua hàm get_secondary_positions() (migration 0012):
 * chỉ admin/đội trưởng nhận được, dùng để chia đội. Người khác nhận Map rỗng.
 * Lỗi (vd. chưa chạy migration) → Map rỗng: chia đội chỉ dùng vị trí chính.
 */
export const getSecondaryPositions = cache(async (): Promise<Map<string, Position[]>> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_secondary_positions");
  if (error) {
    console.error("get_secondary_positions failed", error.message);
    return new Map();
  }
  return new Map(((data ?? []) as { id: string; secondary_positions: Position[] }[]).map((r) => [r.id, r.secondary_positions]));
});
