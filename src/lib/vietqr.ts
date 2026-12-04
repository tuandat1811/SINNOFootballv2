/** Đọc nội dung mã VietQR (chuẩn EMVCo) → mã BIN ngân hàng, số tài khoản, tên (nếu có) */
export interface ParsedVietQR {
  bin: string;
  account: string;
  name: string | null;
}

function parseTLV(s: string): Map<string, string> {
  const out = new Map<string, string>();
  let i = 0;
  while (i + 4 <= s.length) {
    const tag = s.slice(i, i + 2);
    const len = Number(s.slice(i + 2, i + 4));
    if (!Number.isFinite(len)) break;
    out.set(tag, s.slice(i + 4, i + 4 + len));
    i += 4 + len;
  }
  return out;
}

export function parseVietQR(payload: string): ParsedVietQR | null {
  const top = parseTLV(payload.trim());
  const merchant = top.get("38");
  if (!merchant) return null;
  const beneficiary = parseTLV(merchant).get("01");
  if (!beneficiary) return null;
  const b = parseTLV(beneficiary);
  const bin = b.get("00");
  const account = b.get("01");
  if (!bin || !account) return null;
  return { bin, account, name: top.get("59")?.trim() || null };
}
