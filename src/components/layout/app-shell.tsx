"use client";

import { ReactNode } from "react";
import { BottomNav } from "@/components/layout/bottom-nav";
import { cn } from "@/lib/utils";

interface AppShellProps {
  children: ReactNode;
  className?: string;
  showBottomNav?: boolean;
}

export function AppShell({
  children,
  className,
  showBottomNav = true,
}: AppShellProps) {
  return (
    <div className="relative mx-auto flex min-h-screen w-full max-w-5xl flex-col bg-app-gradient text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-glow-radial opacity-100" aria-hidden />
      <div className="relative flex min-h-screen flex-col px-4 pb-28 pt-10 sm:px-6">
        <div className={cn("flex-1", className)}>{children}</div>
      </div>
      {showBottomNav && <BottomNav />}
    </div>
  );
}
