'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useUser, useAuth } from '@/firebase';
import { LogOut, LogIn, Compass, Clapperboard, SquarePen, UserCircle } from 'lucide-react';
import { cn } from '@/lib/utils';


export function AppHeader() {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const handleLogout = async () => {
    await auth.signOut();
    router.push('/login');
  };

  const navLinks = [
    { href: '/discover', label: '発見', icon: Compass },
    { href: '/', label: 'フィード', icon: Clapperboard },
    { href: '/generate', label: '音楽生成', icon: SquarePen },
    { href: '/mypage', label: 'マイページ', icon: UserCircle },
  ];

  return (
    <footer className="sticky bottom-0 z-10 flex w-full items-center justify-center border-t bg-background/95 p-2 backdrop-blur-sm md:hidden">
      <nav className="flex w-full items-center justify-around">
        {navLinks.map(link => {
          const Icon = link.icon;
          const isActive = pathname === link.href;
          if (isActive) return null;
          return (
            <Button
              key={link.href}
              variant="ghost"
              size="sm"
              onClick={() => router.push(link.href)}
              className={cn(
                "flex h-auto flex-col items-center justify-center gap-1 p-2",
                "text-muted-foreground"
              )}
            >
              <Icon className="h-6 w-6" />
              <span className="text-xs">{link.label}</span>
            </Button>
          );
        })}
         {isUserLoading ? (
          <div className="h-9 w-9 animate-pulse rounded-md bg-muted-foreground/20"></div>
        ) : user ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className="flex h-auto flex-col items-center justify-center gap-1 p-2 text-muted-foreground"
          >
            <LogOut className="h-6 w-6" />
            <span className="text-xs">ログアウト</span>
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push('/login')}
            className="flex h-auto flex-col items-center justify-center gap-1 p-2 text-muted-foreground"
          >
            <LogIn className="h-6 w-6" />
            <span className="text-xs">ログイン</span>
          </Button>
        )}
      </nav>
    </footer>
  );
}
