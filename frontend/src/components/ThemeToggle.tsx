'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useUIStore } from '@/store/useUIStore';
import type { ThemePreference } from '@/types';

const order: ThemePreference[] = ['system', 'light', 'dark'];

export function ThemeToggle() {
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);

  const nextTheme = () => {
    const idx = order.indexOf(theme);
    setTheme(order[(idx + 1) % order.length]);
  };

  const Icon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;
  const label = theme === 'light' ? 'Light' : theme === 'dark' ? 'Dark' : 'System';

  return (
    <button
      type="button"
      onClick={nextTheme}
      title={`Theme: ${label} (click to switch)`}
      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition hover:text-[var(--ink-primary)]"
    >
      <Icon className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
