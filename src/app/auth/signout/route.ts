import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Xoá phiên rồi về trang đăng nhập. Dùng khi JWT còn hạn nhưng không còn profile
 * (vd. tài khoản đã bị xoá): nếu chỉ redirect("/login") thì proxy lại đẩy về "/" → lặp vô hạn.
 * Không dùng <Link> tới route này (prefetch sẽ đăng xuất người dùng).
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login", request.url));
}
