/** Ngân hàng phổ biến hỗ trợ VietQR (mã BIN theo NAPAS) */
export const BANKS: { bin: string; code: string; name: string }[] = [
  { bin: "970436", code: "VCB", name: "Vietcombank" },
  { bin: "970418", code: "BIDV", name: "BIDV" },
  { bin: "970415", code: "ICB", name: "VietinBank" },
  { bin: "970405", code: "VBA", name: "Agribank" },
  { bin: "970422", code: "MB", name: "MB Bank" },
  { bin: "970407", code: "TCB", name: "Techcombank" },
  { bin: "970416", code: "ACB", name: "ACB" },
  { bin: "970432", code: "VPB", name: "VPBank" },
  { bin: "970423", code: "TPB", name: "TPBank" },
  { bin: "970403", code: "STB", name: "Sacombank" },
  { bin: "970441", code: "VIB", name: "VIB" },
  { bin: "970443", code: "SHB", name: "SHB" },
  { bin: "970426", code: "MSB", name: "MSB" },
  { bin: "970448", code: "OCB", name: "OCB" },
  { bin: "970437", code: "HDB", name: "HDBank" },
  { bin: "970454", code: "VCCB", name: "Bản Việt" },
  { bin: "970429", code: "SCB", name: "SCB" },
  { bin: "970431", code: "EIB", name: "Eximbank" },
  { bin: "970440", code: "SEAB", name: "SeABank" },
  { bin: "970449", code: "LPB", name: "LPBank" },
  { bin: "546034", code: "CAKE", name: "CAKE by VPBank" },
  { bin: "963388", code: "TIMO", name: "Timo" },
];

export const bankName = (bin: string | null) => BANKS.find((b) => b.bin === bin)?.name ?? bin ?? "";

export function vietQrUrl(opts: { bin: string; account: string; accountName?: string | null; amount: number; content: string }) {
  const q = new URLSearchParams({ amount: String(opts.amount), addInfo: opts.content });
  if (opts.accountName) q.set("accountName", opts.accountName);
  return `https://img.vietqr.io/image/${opts.bin}-${encodeURIComponent(opts.account)}-compact2.png?${q}`;
}
