import Image from "next/image";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-white px-5 py-10">
      {/* Hoạ tiết tangram nền */}
      <div aria-hidden className="pointer-events-none absolute -left-16 -top-16 size-48 rotate-45 bg-brand-yellow/60" />
      <div aria-hidden className="pointer-events-none absolute -bottom-20 -right-10 size-56 rotate-12 bg-brand-red/10" style={{ clipPath: "polygon(0 0, 100% 100%, 0 100%)" }} />
      <div aria-hidden className="pointer-events-none absolute right-6 top-24 size-16 bg-brand-navy/10" style={{ clipPath: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)" }} />

      <div className="relative w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <Image src="/brand/logo-mark.png" alt="SINNO" width={84} height={84} priority />
          <p className="mt-3 font-display text-3xl font-bold tracking-tight">
            <span className="text-brand-red">SINNO</span>
            <span className="text-brand-navy">Football</span>
          </p>
          <p className="text-sm text-muted">SoICT Innovation Club</p>
        </div>
        {children}
      </div>
    </main>
  );
}
