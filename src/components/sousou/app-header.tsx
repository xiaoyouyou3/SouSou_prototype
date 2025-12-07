'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useUser, useAuth } from '@/firebase';
import { LogOut, User as UserIcon, LogIn, Compass, Clapperboard, SquarePen, UserCircle } from 'lucide-react';

interface AppHeaderProps {
  // Add any props you might need in the future
}

export function AppHeader({}: AppHeaderProps) {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const handleLogout = async () => {
    await auth.signOut();
    router.push('/');
  };

  const navLinks = [
    { href: '/discover', label: '発見', icon: Compass, pagePath: '/discover' },
    { href: '/feed', label: 'フィード', icon: Clapperboard, pagePath: '/feed' },
    { href: '/', label: '音楽生成', icon: SquarePen, pagePath: '/' },
    { href: '/mypage', label: 'マイページ', icon: UserCircle, pagePath: '/mypage' },
  ];

  return (
    <header className="flex w-full items-center justify-between p-4 flex-shrink-0">
      <div className="flex items-center gap-2">
        <img src="/logo_new.png" alt="SouSou Logo" className="h-8 w-8" />
        <h1 className="font-headline text-xl font-bold tracking-tight text-foreground hidden sm:block">
          SouSou
        </h1>
      </div>

      <nav className="hidden md:flex items-center gap-2">
        {navLinks.map(link => {
          const Icon = link.icon;
          if (pathname === link.pagePath) return null;
          return (
            <Button key={link.href} variant="ghost" size="sm" onClick={() => router.push(link.href)}>
              <Icon /> {link.label}
            </Button>
          );
        })}
      </nav>

      <div className="flex items-center gap-2">
        {isUserLoading ? (
          <div className="h-9 w-24 animate-pulse rounded-md bg-muted"></div>
        ) : user ? (
          <>
            {pathname !== '/mypage' && (
              <Button variant="ghost" size="icon" onClick={() => router.push('/mypage')} aria-label="マイページ">
                <UserIcon />
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="ログアウト">
              <LogOut />
            </Button>
          </>
        ) : (
          <Button onClick={() => router.push('/login')}>
            <LogIn />
            ログイン
          </Button>
        )}
      </div>
    </header>
  );
}
