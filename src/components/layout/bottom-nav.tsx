"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Music, UserRound, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "ホーム", icon: Home },
  { href: '/craft', label: 'Vibes', icon: Music },
  { href: "/profile", label: "マイページ", icon: UserRound },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-md px-4 pb-6">
      <div className="flex items-center justify-between gap-2 rounded-full bg-surface/80 px-4 py-3 shadow-nav backdrop-blur-xl ring-1 ring-white/10">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href || pathname?.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-1 rounded-full px-3 py-2 text-[11px] font-medium transition",
                isActive
                  ? "text-white drop-shadow-neon"
                  : "text-white/60 hover:text-white"
              )}
            >
              <Icon className={cn("h-5 w-5", isActive ? "stroke-[2.25]" : "stroke-[1.75]")} />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
