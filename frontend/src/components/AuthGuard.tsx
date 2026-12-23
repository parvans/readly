'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ReadlyLogo } from '@/components/ReadlyLogo';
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
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--paper-bg)]">
        <ReadlyLogo size="md" />
        <p className="text-sm text-[var(--ink-muted)]">Opening your library…</p>
      </div>
    );
  }

  return <>{children}</>;
}
