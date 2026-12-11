import "server-only";
import { vietQrUrl } from "@/lib/banks";
import { shortName, toTransferText } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Due, Profile, Settings } from "@/lib/types";

/**
 * Dữ liệu thanh toán của 1 khoản thu: người trả, nội dung chuyển khoản, ảnh QR.
 * Dùng chung cho trang thanh toán và route tải ảnh QR để 2 nơi luôn ra cùng một mã.
 * null = không tìm thấy khoản (hoặc RLS không cho xem).
 */
export async function getPayInfo(id: string, me: Profile) {
  const supabase = await createClient();
  const [{ data: dueData }, { data: s }] = await Promise.all([
    supabase.from("dues").select("*").eq("id", id).maybeSingle(),
    supabase.from("settings").select("*").eq("id", 1).single(),
  ]);
  if (!dueData) return null;
  const due = dueData as Due;
  const settings = s as Settings;

  // Nội dung chuyển khoản mang tên người phải trả (không phải người đang xem, vd. admin mở hộ)
  let payer = due.guest_name ?? "";
  if (due.member_id === me.id) payer = shortName(me);
  else if (due.member_id) {
    const { data: p } = await supabase.from("profiles").select("full_name, nickname").eq("id", due.member_id).maybeSingle();
    if (p) payer = shortName(p);
  }
  const content = toTransferText(`SINNO ${due.code} ${payer}`).slice(0, 25);

  // VietQR: số tiền + nội dung điền sẵn. Không có số tài khoản thì dùng ảnh QR admin tải lên (phải tự nhập).
  const ready = !!(settings.bank_bin && settings.bank_account);
  const qr = ready
    ? {
        kind: "vietqr" as const,
        url: vietQrUrl({
          bin: settings.bank_bin!,
          account: settings.bank_account!,
          accountName: settings.account_name,
          amount: due.amount,
          content,
        }),
      }
    : settings.qr_image_url
      ? { kind: "static" as const, url: settings.qr_image_url }
      : null;

  return { due, settings, payer, content, qr };
}
