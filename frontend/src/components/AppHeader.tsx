'use client';

import { useEffect, useRef, type FormEvent } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  BookmarkPlus,
  BookOpen,
  Layers,
  Loader2,
  LogOut,
  Search,
  X,
} from 'lucide-react';
import { ReadlyLogo } from '@/components/ReadlyLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuthStore } from '@/store/useAuthStore';
import { useBookSearchStore } from '@/store/useBookSearchStore';

const navItems = [
  { href: '/dashboard', label: 'Library', ariaLabel: 'Library', icon: BookOpen },
  { href: '/shelves', label: 'Shelves', ariaLabel: 'Shelves and Categories', icon: Layers },
  { href: '/loans', label: 'Loans', ariaLabel: 'Loans', icon: ArrowLeftRight },
  { href: '/wishlist', label: 'Wishlist', ariaLabel: 'Wishlist', icon: BookmarkPlus },
];

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { query, isSearching, setQuery, startSearch, clearSearch } = useBookSearchStore();

  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      const isDesktop =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(min-width: 768px)').matches;
      (isDesktop ? desktopInputRef.current : mobileInputRef.current)?.focus();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleLogout = async () => {
    clearSearch();
    await logout();
    router.push('/login');
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      void startSearch(query);
      if (pathname !== '/search') {
        router.push('/search');
      }
      return;
    }

    const targetUrl = `/search?q=${encodeURIComponent(trimmed)}`;
    if (pathname !== '/search') {
      router.push(targetUrl);
    } else {
      router.replace(targetUrl);
    }
    void startSearch(trimmed);
  };

  const handleClearSearch = () => {
    clearSearch();
    if (pathname === '/search') {
      router.replace('/search');
    }
    const isDesktop =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(min-width: 768px)').matches;
    (isDesktop ? desktopInputRef.current : mobileInputRef.current)?.focus();
  };

  const handleInputChange = (value: string) => {
    const wasEmpty = query.trim().length === 0;
    setQuery(value);
    if (!wasEmpty && value.trim().length === 0 && pathname === '/search') {
      router.replace('/search');
    }
  };

  const displayName = user?.name || user?.email || '';
  const initial = displayName ? displayName.trim().charAt(0).toUpperCase() : 'R';
  const showClear = query.length > 0 || isSearching;

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--paper-border)] bg-[var(--paper-bg)]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-4 lg:gap-6">
          <Link href="/dashboard" className="shrink-0 rounded-lg">
            <ReadlyLogo size="sm" />
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-0.5 md:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.ariaLabel}
                  aria-current={active ? 'page' : undefined}
                  className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm transition ${
                    active
                      ? 'font-semibold text-[var(--ink-primary)]'
                      : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]/60 hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-[var(--accent)]' : ''}`} />
                  <span>{item.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 -bottom-[13px] h-[2px] rounded-full bg-[var(--accent)]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Desktop Header Book Search */}
        <form
          role="search"
          aria-label="Search books to buy"
          onSubmit={handleSearchSubmit}
          className="relative hidden flex-1 md:block md:max-w-xs lg:max-w-sm"
        >
          <button
            type="submit"
            aria-label="Search books"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--ink-muted)] transition hover:text-[var(--accent)]"
          >
            {isSearching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
          </button>
          <input
            ref={desktopInputRef}
            id="header-book-search-desktop"
            type="text"
            value={query}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && showClear) {
                e.preventDefault();
                handleClearSearch();
              }
            }}
            placeholder="Search books to add to wishlist…"
            aria-label="Search books to add to wishlist"
            className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] py-1.5 pl-9 pr-8 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none transition focus:border-[var(--accent)]"
          />
          {showClear && (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Clear search"
              title="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[var(--ink-muted)] transition hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </form>

        <div className="flex shrink-0 items-center gap-2">
          {user && (
            <div className="hidden items-center gap-2 pr-1 xl:flex">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={displayName}
                  className="h-7 w-7 rounded-full border border-[var(--paper-border)] object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-soft)] font-display text-xs font-semibold text-[var(--accent)]"
                >
                  {initial}
                </span>
              )}
              <span className="max-w-[140px] truncate text-xs font-medium text-[var(--ink-secondary)]">
                {displayName}
              </span>
            </div>
          )}
          <ThemeToggle />
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Logout"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition hover:border-[var(--paper-border-strong)] hover:text-[var(--ink-primary)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>

      {/* Mobile Header Book Search */}
      <div className="border-t border-[var(--paper-border)]/70 px-4 py-2 md:hidden">
        <form
          role="search"
          aria-label="Search books to buy"
          onSubmit={handleSearchSubmit}
          className="relative flex items-center gap-2"
        >
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]">
              {isSearching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
            </span>
            <input
              ref={mobileInputRef}
              id="header-book-search-mobile"
              type="text"
              value={query}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && showClear) {
                  e.preventDefault();
                  handleClearSearch();
                }
              }}
              placeholder="Search books to add to wishlist…"
              aria-label="Search books to add to wishlist"
              className="w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] py-1.5 pl-9 pr-8 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none transition focus:border-[var(--accent)]"
            />
            {showClear && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                title="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[var(--ink-muted)] transition hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[#FCFBF7] dark:text-[#121519]"
          >
            Search
          </button>
        </form>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="flex items-center gap-1 overflow-x-auto border-t border-[var(--paper-border)] px-4 py-2 md:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.ariaLabel}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
