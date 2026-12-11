import { NextResponse } from "next/server";
import sharp from "sharp";
import { requireActive } from "@/lib/auth";
import { getPayInfo } from "../pay-info";

/**
 * Tải ảnh QR của 1 khoản thu về máy (nút "Lưu ảnh QR" dưới mã).
 * Ảnh nằm ở img.vietqr.io / Supabase Storage (khác domain) nên trình duyệt không cho tải trực tiếp:
 * server lấy ảnh rồi trả lại cùng domain, kèm tên file.
 */
export async function GET(_req: Request, ctx: RouteContext<"/fund/pay/[id]/qr">) {
  const { id } = await ctx.params;
  const me = await requireActive();
  const info = await getPayInfo(id, me);
  if (!info?.qr) return new NextResponse("Không có mã QR", { status: 404 });

  // Chỉ lấy ảnh từ 2 nguồn đã biết, không đi tới địa chỉ tuỳ ý
  const src = new URL(info.qr.url);
  const allowed = new Set(["img.vietqr.io", new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).host]);
  if (src.protocol !== "https:" || !allowed.has(src.host)) {
    return new NextResponse("Nguồn ảnh QR không hợp lệ", { status: 400 });
  }

  const upstream = await fetch(src, { cache: "no-store" });
  const type = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok || !type.startsWith("image/")) {
    return new NextResponse("Không tải được ảnh QR", { status: 502 });
  }

  // VietQR trả ảnh SVG (kể cả khi link ghi .png): iPhone không lưu SVG vào Ảnh, app ngân hàng
  // không quét được → đổi sang PNG nền trắng, nét đủ to để quét. Ảnh JPG/PNG giữ nguyên.
  let body: BodyInit = upstream.body!;
  let outType = type;
  if (type.includes("svg")) {
    const svg = Buffer.from(await upstream.arrayBuffer());
    const png = await sharp(svg, { density: 216 }).flatten({ background: "#ffffff" }).png().toBuffer();
    body = new Uint8Array(png);
    outType = "image/png";
  }
  const ext = outType.includes("jpeg") ? "jpg" : outType.split("/")[1]?.split(/[+;]/)[0] || "png";
  return new NextResponse(body, {
    headers: {
      "Content-Type": outType,
      "Content-Disposition": `attachment; filename="SINNO-${info.due.code}-QR.${ext}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
