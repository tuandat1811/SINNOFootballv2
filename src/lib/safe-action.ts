import "server-only";
import { unstable_rethrow } from "next/navigation";
import { errorResult, type ActionResult } from "@/lib/action-result";

/** Chạy action, bắt lỗi thành { error } (vẫn để redirect()/notFound() hoạt động). */
export async function safe(fn: () => Promise<ActionResult | void>): Promise<ActionResult> {
  try {
    return (await fn()) ?? { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    return errorResult(e);
  }
}

/** Ném lỗi nếu truy vấn Supabase thất bại. */
export function must<T extends { error: { message: string } | null }>(res: T): T {
  if (res.error) throw new Error(res.error.message);
  return res;
}
