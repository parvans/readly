'use client';

import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface BookCoverProps {
  title: string;
  author: string;
  coverImageUrl?: string;
  className?: string;
}

export function BookCover({
  title,
  author,
  coverImageUrl,
  className = 'h-24 w-16',
}: BookCoverProps) {
  const [imgError, setImgError] = useState(false);

  if (coverImageUrl && !imgError) {
    return (
      <img
        src={coverImageUrl}
        alt={`Cover of ${title}`}
        onError={() => setImgError(true)}
        className={`shrink-0 rounded-md border border-[var(--paper-border)] object-cover bg-[var(--paper-muted)] ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex shrink-0 flex-col justify-between rounded-md border border-[var(--paper-border)] bg-[var(--paper-muted)] p-2 text-left ${className}`}
    >
      <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" />
      <div className="overflow-hidden">
        <p className="line-clamp-2 text-[10px] font-semibold leading-tight text-[var(--ink-primary)]">
          {title}
        </p>
        <p className="mt-0.5 truncate text-[9px] text-[var(--ink-muted)]">{author}</p>
      </div>
    </div>
  );
}
