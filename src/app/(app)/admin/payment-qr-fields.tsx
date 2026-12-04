"use client";
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { ClipboardPaste, ImagePlus, LoaderCircle, X } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { BANKS, bankName } from "@/lib/banks";
import { createClient } from "@/lib/supabase/client";
import { parseVietQR } from "@/lib/vietqr";

interface Props {
  userId: string;
  initial: { bank_bin: string | null; bank_account: string | null; account_name: string | null; qr_image_url: string | null };
}

/** Đọc mã QR từ ảnh (thu nhỏ trước để nhanh và ổn định) */
async function decodeQR(blob: Blob): Promise<string | null> {
  const bmp = await createImageBitmap(blob);
  for (const max of [1000, 1600, 600]) {
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    const res = jsQR(ctx.getImageData(0, 0, w, h).data, w, h);
    if (res?.data) return res.data;
  }
  return null;
}

/**
 * Phần cài đặt tài khoản nhận tiền: dán (Ctrl+V) hoặc chọn ảnh mã QR ngân hàng
 * → tự điền ngân hàng + số tài khoản, ảnh được lưu lại để hiển thị dự phòng.
 */
export function PaymentQrFields({ userId, initial }: Props) {
  const [bin, setBin] = useState(initial.bank_bin ?? "");
  const [account, setAccount] = useState(initial.bank_account ?? "");
  const [name, setName] = useState(initial.account_name ?? "");
  const [qrUrl, setQrUrl] = useState(initial.qr_image_url ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "green" | "red" | "yellow"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleImage(blob: Blob) {
    setBusy(true);
    setMsg(null);
    try {
      const payload = await decodeQR(blob);
      const parsed = payload ? parseVietQR(payload) : null;

      const supabase = createClient();
      const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
      const path = `${userId}/payment-qr-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("avatars").upload(path, blob, { contentType: blob.type || "image/png", upsert: true });
      if (error) throw error;
      setQrUrl(supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl);

      if (parsed) {
        setBin(parsed.bin);
        setAccount(parsed.account);
        if (parsed.name) setName(parsed.name);
        const known = BANKS.some((b) => b.bin === parsed.bin);
        setMsg({
          tone: "green",
          text: `Đã đọc mã QR: ${known ? bankName(parsed.bin) : "ngân hàng mã " + parsed.bin} · STK ${parsed.account}. Kiểm tra tên chủ tài khoản rồi bấm Lưu.`,
        });
      } else {
        setMsg({
          tone: "yellow",
          text: payload
            ? "Ảnh có mã QR nhưng không phải VietQR chuyển khoản. Ảnh vẫn được lưu; hãy nhập ngân hàng và số tài khoản bên dưới."
            : "Không đọc được mã QR trong ảnh. Ảnh vẫn được lưu; hãy thử ảnh rõ hơn hoặc nhập tay bên dưới.",
        });
      }
    } catch (e) {
      setMsg({ tone: "red", text: e instanceof Error ? e.message : "Không xử lý được ảnh" });
    } finally {
      setBusy(false);
    }
  }

  // Dán ảnh bằng Ctrl+V khi đang ở trang này
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      const file = item?.getAsFile();
      if (file) {
        e.preventDefault();
        handleImage(file);
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function pasteFromClipboard() {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) return handleImage(await item.getType(type));
      }
      setMsg({ tone: "yellow", text: "Bộ nhớ tạm không có ảnh. Hãy copy ảnh QR trước, hoặc bấm Chọn ảnh." });
    } catch {
      setMsg({ tone: "yellow", text: "Trình duyệt không cho đọc bộ nhớ tạm. Hãy nhấn Ctrl+V trên trang này, hoặc bấm Chọn ảnh." });
    }
  }

  return (
    <div className="space-y-3">
      <input type="hidden" name="qr_image_url" value={qrUrl} />

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files?.[0];
          if (f?.type.startsWith("image/")) handleImage(f);
        }}
        className="rounded-2xl border-2 border-dashed border-line bg-canvas p-3 text-center"
      >
        {qrUrl ? (
          <div className="relative mx-auto w-fit">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrUrl} alt="Mã QR nhận tiền" className="mx-auto max-h-56 rounded-xl" />
            <button
              type="button"
              aria-label="Bỏ ảnh QR"
              onClick={() => setQrUrl("")}
              className="absolute -right-2 -top-2 flex size-7 items-center justify-center rounded-full bg-surface text-muted shadow ring-1 ring-line"
            >
              <X className="size-4" />
            </button>
          </div>
        ) : (
          <p className="py-4 text-sm text-muted">
            Dán ảnh mã QR ngân hàng (Ctrl+V), kéo thả ảnh vào đây,
            <br />
            hoặc bấm nút bên dưới
          </p>
        )}
        <div className="mt-3 flex justify-center gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={pasteFromClipboard} disabled={busy}>
            <ClipboardPaste className="size-4" /> Dán ảnh
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ImagePlus className="size-4" />} Chọn ảnh
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleImage(f);
            e.target.value = "";
          }}
        />
      </div>

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      <Field label="Ngân hàng nhận tiền">
        <Select name="bank_bin" value={bin} onChange={(e) => setBin(e.target.value)}>
          <option value="">— Chọn ngân hàng —</option>
          {bin && !BANKS.some((b) => b.bin === bin) && <option value={bin}>Mã ngân hàng {bin}</option>}
          {BANKS.map((b) => (
            <option key={b.bin} value={b.bin}>
              {b.name} ({b.code})
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Số tài khoản" hint="Tự điền khi dán ảnh QR. Có thể khác số in trên ảnh (số đẹp/alias) – vẫn là cùng tài khoản.">
        <Input name="bank_account" inputMode="numeric" value={account} onChange={(e) => setAccount(e.target.value)} />
      </Field>
      <Field label="Tên chủ tài khoản" hint="Viết không dấu, ví dụ NGUYEN VAN A">
        <Input name="account_name" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
    </div>
  );
}
