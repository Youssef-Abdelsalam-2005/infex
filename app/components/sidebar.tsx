'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Search,
  FolderOpen,
  FileText,
  BookOpen,
  Settings,
  ChevronLeft,
  ChevronRight,
  LogOut,
  User,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useState } from 'react';
import { useSession, signOut } from '@/lib/auth-client';

const navItems = [
  { href: '/app', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/search', icon: Search, label: 'Search' },
  { href: '/collections', icon: FolderOpen, label: 'Collections' },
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
        'fixed left-0 top-0 h-screen z-40 flex flex-col transition-all duration-300 ease-in-out',
        collapsed ? 'w-[72px]' : 'w-[264px]'
      )}
      style={{
        backgroundColor: 'var(--color-sand)',
        borderRight: '1px solid var(--color-stone)',
      }}
    >
      {/* Brand */}
      <div
        className="flex items-center gap-3 px-5 h-16"
        style={{ borderBottom: '1px solid var(--color-stone)' }}
      >
        <div
          className="h-8 w-8 flex items-center justify-center flex-shrink-0 font-bold text-sm"
          style={{
            backgroundColor: 'var(--color-amber)',
            color: '#fff',
            borderRadius: '4px',
            fontFamily: "'Satoshi', sans-serif",
          }}
        >
          IX
        </div>
        {!collapsed && (
          <span
            className="text-lg font-bold tracking-tight"
            style={{ color: 'var(--color-charcoal)', fontFamily: "'Satoshi', sans-serif" }}
          >
            Infex
          </span>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-0.5">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== '/app' && pathname?.startsWith(item.href));

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'group flex items-center gap-3 px-3 py-2 text-sm font-medium transition-colors duration-150',
                collapsed && 'justify-center px-0'
              )}
              style={{
                borderRadius: '4px',
                color: isActive ? 'var(--color-amber)' : 'var(--color-charcoal)',
                backgroundColor: isActive ? 'var(--color-amber-light)' : 'transparent',
                opacity: isActive ? 1 : 0.75,
              }}
              onMouseEnter={(e) => {
                if (!isActive) {
                  (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--color-stone)';
                  (e.currentTarget as HTMLElement).style.opacity = '1';
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent';
                  (e.currentTarget as HTMLElement).style.opacity = '0.75';
                }
              }}
            >
              <item.icon className="h-[17px] w-[17px] flex-shrink-0" />
              {!collapsed && <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* User section */}
      <div
        className="px-3 pb-2 pt-3"
        style={{ borderTop: '1px solid var(--color-stone)' }}
      >
        {session?.user && (
          <div
            className={cn(
              'flex items-center gap-3 px-3 py-2',
              collapsed && 'justify-center px-0'
            )}
          >
            <div
              className="h-7 w-7 flex items-center justify-center flex-shrink-0"
              style={{
                borderRadius: '4px',
                backgroundColor: 'var(--color-stone)',
                color: 'var(--color-charcoal)',
              }}
            >
              <User className="h-3.5 w-3.5" />
            </div>
            {!collapsed && (
              <div className="flex-1 min-w-0">
                <p
                  className="text-sm font-medium truncate"
                  style={{ color: 'var(--color-charcoal)' }}
                >
                  {session.user.name}
                </p>
                <p
                  className="text-[11px] truncate"
                  style={{ color: 'var(--color-gray-cool)' }}
                >
                  {session.user.email}
                </p>
              </div>
            )}
            {!collapsed && (
              <button
                onClick={handleSignOut}
                title="Sign out"
                className="p-1.5 transition-colors duration-150"
                style={{ borderRadius: '4px', color: 'var(--color-gray-cool)' }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--color-stone)';
                  (e.currentTarget as HTMLElement).style.color = 'var(--color-charcoal)';
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent';
                  (e.currentTarget as HTMLElement).style.color = 'var(--color-gray-cool)';
                }}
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
            className="flex items-center justify-center w-full py-2 transition-colors duration-150"
            style={{ borderRadius: '4px', color: 'var(--color-gray-cool)' }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--color-stone)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent';
            }}
          >
            <LogOut className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Collapse toggle */}
      <div className="px-3 pb-4">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex items-center justify-center w-full py-2 text-sm transition-colors duration-150"
          style={{ borderRadius: '4px', color: 'var(--color-gray-cool)' }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--color-stone)';
            (e.currentTarget as HTMLElement).style.color = 'var(--color-charcoal)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent';
            (e.currentTarget as HTMLElement).style.color = 'var(--color-gray-cool)';
          }}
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
