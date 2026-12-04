import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-sm px-5 py-16 text-center">
      <p className="font-display text-5xl font-bold text-brand-navy">404</p>
      <p className="mt-2 text-muted">Không tìm thấy trang.</p>
      <Link href="/" className={buttonClass("primary") + " mt-6"}>Về trang chủ</Link>
    </div>
  );
}
