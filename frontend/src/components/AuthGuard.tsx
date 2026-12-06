'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/useAuthStore';

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, checked, fetchMe } = useAuthStore();

  useEffect(() => {
    if (!checked) {
      void fetchMe();
    }
  }, [checked, fetchMe]);

  useEffect(() => {
    if (checked && !user) {
      router.replace('/login');
    }
  }, [checked, user, router]);

  if (!checked || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--paper-bg)]">
        <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-surface)] px-6 py-4 text-sm text-[var(--ink-secondary)]">
          Opening your library...
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
