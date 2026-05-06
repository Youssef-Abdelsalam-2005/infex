'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Folder, FileText, Search, Zap, ChevronLeft, ChevronRight, LogOut, User, Settings, BookOpen } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useState } from 'react';
import { useSession, signOut } from '@/lib/auth-client';

const navItems = [
  { href: '/search', icon: Search, label: 'Search' },
  { href: '/collections', icon: Folder, label: 'Collections' },
  { href: '/documents', icon: FileText, label: 'Documents' },
  { href: '/docs', icon: BookOpen, label: 'API Docs' },
  { href: '/settings', icon: Settings, label: 'Settings' },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const [collapsed, setCollapsed] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    router.push('/login');
    router.refresh();
  };

  return (
    <aside
      className={cn(
        'fixed left-0 top-0 h-screen z-40 flex flex-col border-r border-border bg-sidebar transition-all duration-300 ease-in-out',
        collapsed ? 'w-[72px]' : 'w-[264px]'
      )}
    >
      {/* Brand */}
      <div className="flex items-center gap-3 px-5 h-16 border-b border-border">
        <div className="relative flex-shrink-0">
          <div className="h-9 w-9 rounded-xl bg-primary flex items-center justify-center animate-glow">
            <Zap className="h-5 w-5 text-primary-foreground" />
          </div>
        </div>
        {!collapsed && (
          <div className="animate-fade-in">
            <h1 className="text-lg font-bold tracking-tight text-foreground">
              Infex
            </h1>
            <p className="text-[11px] text-muted-foreground leading-none">
              Semantic Search
            </p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href === '/collections' && pathname?.startsWith('/collections'));

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                collapsed && 'justify-center px-0',
                isActive
                  ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20'
                  : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
              )}
            >
              <item.icon
                className={cn(
                  'h-[18px] w-[18px] flex-shrink-0 transition-transform duration-200',
                  !isActive && 'group-hover:scale-110'
                )}
              />
              {!collapsed && (
                <span className="animate-fade-in">{item.label}</span>
              )}
              {isActive && (
                <div className="absolute -left-3 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-primary-foreground/40" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* User section */}
      <div className="px-3 pb-2 border-t border-border pt-3">
        {session?.user && (
          <div
            className={cn(
              'flex items-center gap-3 rounded-xl px-3 py-2',
              collapsed && 'justify-center px-0'
            )}
          >
            <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
              <User className="h-4 w-4 text-primary" />
            </div>
            {!collapsed && (
              <div className="flex-1 min-w-0 animate-fade-in">
                <p className="text-sm font-medium text-foreground truncate">
                  {session.user.name}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {session.user.email}
                </p>
              </div>
            )}
            {!collapsed && (
              <button
                onClick={handleSignOut}
                title="Sign out"
                className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors duration-200 animate-fade-in"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
        {collapsed && session?.user && (
          <button
            onClick={handleSignOut}
            title="Sign out"
            className="flex items-center justify-center w-full rounded-xl py-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors duration-200 mb-1"
          >
            <LogOut className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Collapse button */}
      <div className="px-3 pb-4">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex items-center justify-center w-full rounded-xl py-2 text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors duration-200"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>
      </div>
    </aside>
  );
}

