"use client";
import { useRef, useState, useTransition } from "react";
import { Camera, LoaderCircle } from "lucide-react";
import { Avatar } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { setAvatar } from "./actions";

/** Thu nhỏ ảnh về 400px trước khi tải lên để tiết kiệm dung lượng */
async function resize(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const size = 400;
  const scale = Math.max(size / bmp.width, size / bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const w = bmp.width * scale;
  const h = bmp.height * scale;
  ctx.drawImage(bmp, (size - w) / 2, (size - h) / 2, w, h);
  return new Promise((res) => canvas.toBlob((b) => res(b!), "image/jpeg", 0.85));
}

export function AvatarUpload({ userId, name, url }: { userId: string; name: string; url: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(url);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File) {
    setError(null);
    start(async () => {
      try {
        const blob = await resize(file);
        const supabase = createClient();
        const path = `${userId}/avatar-${Date.now()}.jpg`;
        const { error: upErr } = await supabase.storage.from("avatars").upload(path, blob, {
          contentType: "image/jpeg",
          upsert: true,
        });
        if (upErr) throw upErr;
        const { data } = supabase.storage.from("avatars").getPublicUrl(path);
        const res = await setAvatar(data.publicUrl);
        if (res?.error) throw new Error(res.error);
        setPreview(data.publicUrl);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Tải ảnh thất bại");
      }
    });
  }

  return (
    <div className="flex flex-col items-center">
      <button type="button" onClick={() => input.current?.click()} className="relative" aria-label="Đổi ảnh đại diện">
        <Avatar name={name} url={preview} size={88} />
        <span className="absolute bottom-0 right-0 flex size-8 items-center justify-center rounded-full bg-brand-red text-white ring-2 ring-surface">
          {pending ? <LoaderCircle className="size-4 animate-spin" /> : <Camera className="size-4" />}
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
      />
      {error && <p className="mt-2 text-xs text-brand-red">{error}</p>}
    </div>
  );
}
