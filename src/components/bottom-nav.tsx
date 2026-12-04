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

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href) || (href === "/schedule" && path.startsWith("/matches"));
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
