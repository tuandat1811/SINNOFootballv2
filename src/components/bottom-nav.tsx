"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, House, UserRound, Users, Wallet } from "lucide-react";
import { cn } from "@/components/ui";

const items = [
  { href: "/", label: "Trang chủ", icon: House },
  { href: "/schedule", label: "Lịch đá", icon: CalendarDays },
  { href: "/fund", label: "Quỹ", icon: Wallet },
  { href: "/members", label: "Thành viên", icon: Users },
  { href: "/profile", label: "Tôi", icon: UserRound },
];

function useIsActive() {
  const path = usePathname();
  return (href: string) =>
    href === "/" ? path === "/" : path.startsWith(href) || (href === "/schedule" && path.startsWith("/matches"));
}

/** Thanh điều hướng dưới đáy – chỉ hiện trên điện thoại */
export function BottomNav() {
  const isActive = useIsActive();
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur md:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <li key={href}>
              <Link
                href={href}
                className={cn(
                  "relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium",
                  active ? "text-brand-red" : "text-muted",
                )}
              >
                {active && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-brand-red" />}
                <Icon className="size-5.5" strokeWidth={active ? 2.4 : 1.8} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Menu ngang trên header – hiện từ tablet trở lên */
export function TopNav() {
  const isActive = useIsActive();
  return (
    <nav className="hidden md:block">
      <ul className="flex items-center gap-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <li key={href}>
              <Link
                href={href}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition",
                  active ? "bg-brand-red/10 text-brand-red" : "text-muted hover:bg-canvas hover:text-fg",
                )}
              >
                <Icon className="size-4" strokeWidth={active ? 2.4 : 2} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
