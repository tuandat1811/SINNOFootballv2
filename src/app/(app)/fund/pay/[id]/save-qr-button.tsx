"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Download, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui";

async function loadQr(href: string, name: string) {
  const res = await fetch(href);
  if (!res.ok) throw new Error(String(res.status));
  const blob = await res.blob();
  const type = blob.type || "image/png";
  const ext = type.includes("jpeg") ? "jpg" : type.split("/")[1]?.split(/[+;]/)[0] || "png";
  return new File([blob], `${name}.${ext}`, { type });
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Lưu ảnh QR về máy để mở app ngân hàng → quét từ ảnh.
 * Điện thoại: mở bảng chia sẻ của hệ điều hành (iPhone có "Lưu hình ảnh" vào Ảnh).
 * Máy tính / trình duyệt không chia sẻ được file: tải file ảnh về như bình thường.
 * Ảnh được tải sẵn khi mở trang: Safari chỉ cho mở bảng chia sẻ ngay trong lúc bấm,
 * chờ tải ảnh xong mới mở sẽ bị chặn.
 */
export function SaveQrButton({ href, name }: { href: string; name: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const fileRef = useRef<Promise<File> | null>(null);

  useEffect(() => {
    const p = loadQr(href, name);
    p.catch(() => {}); // lỗi sẽ báo khi người dùng bấm
    fileRef.current = p;
  }, [href, name]);

  async function save() {
    setState("busy");
    try {
      const file = await (fileRef.current ??= loadQr(href, name));
      const touch = window.matchMedia("(pointer: coarse)").matches;
      if (touch && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
        } catch (e) {
          const err = (e as Error).name;
          if (err === "AbortError") return setState("idle"); // người dùng đóng bảng chia sẻ
          if (err !== "NotAllowedError") throw e;
          download(file); // trình duyệt không cho mở bảng chia sẻ → tải file về
        }
      } else {
        download(file);
      }
      setState("done");
      setTimeout(() => setState("idle"), 2500);
    } catch {
      fileRef.current = null; // bấm lại sẽ tải lại ảnh
      setState("error");
    }
  }

  return (
    <div className="mt-3">
      <Button type="button" variant="secondary" className="w-full" disabled={state === "busy"} onClick={save}>
        {state === "busy" ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : state === "done" ? (
          <Check className="size-4 text-success" />
        ) : (
          <Download className="size-4" />
        )}
        {state === "done" ? "Đã lưu ảnh QR" : "Lưu ảnh QR"}
      </Button>
      {state === "error" && (
        <p className="mt-1.5 text-xs text-brand-red">
          Không lưu được ảnh. Hãy chụp màn hình mã QR, hoặc{" "}
          <a href={href} className="underline">
            mở ảnh để lưu
          </a>
          .
        </p>
      )}
    </div>
  );
}
