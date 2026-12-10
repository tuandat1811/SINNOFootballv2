import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";

/**
 * Mở một thông báo: đánh dấu đã đọc rồi chuyển tới trang của thông báo.
 * Dùng cho cả danh sách thông báo trong app lẫn khi bấm thông báo đẩy trên điện thoại.
 * RLS chỉ cho đọc/sửa thông báo của chính mình – id của người khác hoặc id lạ → về trang chủ.
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/notifications/[id]/open">) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("url, read_at").eq("id", id).maybeSingle();
  if (data && !data.read_at) {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
  }
  return NextResponse.redirect(new URL(safeNextPath(data?.url ?? "/"), req.url), 303);
}
