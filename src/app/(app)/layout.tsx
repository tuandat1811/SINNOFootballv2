import Link from "next/link";
import { Bell, ShieldCheck } from "lucide-react";
import { BottomNav, TopNav } from "@/components/bottom-nav";
import { Logo } from "@/components/ui";
import { isAdmin, requireActive } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const me = await requireActive();
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", me.id)
    .is("read_at", null);

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-lg items-center justify-between gap-4 px-4 md:h-16 md:max-w-5xl md:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2">
            <Logo size={30} />
            <span className="font-display text-lg font-bold tracking-tight md:hidden lg:inline">
              <span className="text-brand-red">SINNO</span>
              <span className="text-accent">Football</span>
            </span>
          </Link>
          <TopNav />
          <div className="flex items-center gap-1">
            {isAdmin(me) && (
              <Link href="/admin" aria-label="Quản trị" className="rounded-full p-2 text-accent hover:bg-canvas">
                <ShieldCheck className="size-5.5" />
              </Link>
            )}
            <Link href="/notifications" aria-label="Thông báo" className="relative rounded-full p-2 text-accent hover:bg-canvas">
              <Bell className="size-5.5" />
              {!!count && (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-red px-1 text-[10px] font-bold text-white">
                  {count > 9 ? "9+" : count}
                </span>
              )}
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-lg px-4 pb-28 pt-4 md:max-w-5xl md:px-6 md:pb-12 md:pt-8">{children}</main>
      <BottomNav />
    </div>
  );
}
