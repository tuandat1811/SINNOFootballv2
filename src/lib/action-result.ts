export type ActionResult = { error?: string; ok?: string | true } | null;

export function errorResult(e: unknown): ActionResult {
  if (e && typeof e === "object" && "message" in e) return { error: String((e as { message: string }).message) };
  return { error: "Đã có lỗi xảy ra" };
}
