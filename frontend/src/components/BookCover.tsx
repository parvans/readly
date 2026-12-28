'use client';

import { useEffect, useState } from 'react';

interface BookCoverProps {
  title: string;
  author: string;
  coverImageUrl?: string;
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const CLOTH_BINDINGS = [
  { bg: '#274059', rule: 'rgba(234, 212, 168, 0.34)', text: '#F7F2E7', sub: 'rgba(247, 242, 231, 0.72)' },
  { bg: '#5E2F36', rule: 'rgba(234, 212, 168, 0.34)', text: '#F7F2E7', sub: 'rgba(247, 242, 231, 0.72)' },
  { bg: '#2B5246', rule: 'rgba(234, 212, 168, 0.32)', text: '#F6F3EC', sub: 'rgba(246, 243, 236, 0.72)' },
  { bg: '#3E4B57', rule: 'rgba(230, 214, 180, 0.32)', text: '#F5F2EB', sub: 'rgba(245, 242, 235, 0.72)' },
  { bg: '#5C4632', rule: 'rgba(238, 218, 174, 0.36)', text: '#F9F4E8', sub: 'rgba(249, 244, 232, 0.74)' },
  { bg: '#264D59', rule: 'rgba(232, 214, 178, 0.32)', text: '#F5F3EC', sub: 'rgba(245, 243, 236, 0.72)' },
];

function hashTitle(title: string): number {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % CLOTH_BINDINGS.length;
}

export function BookCover({
  title,
  author,
  coverImageUrl,
  className = 'h-24 w-16',
  size = 'sm',
}: BookCoverProps) {
  const [imgError, setImgError] = useState(false);
  const edgeClass = size === 'lg' ? 'book-edge-lg' : 'book-edge';

  useEffect(() => {
    setImgError(false);
  }, [coverImageUrl]);

  if (coverImageUrl && !imgError) {
    return (
      <div className={`relative shrink-0 overflow-hidden bg-[var(--paper-muted)] ${edgeClass} ${className}`}>
        <img
          src={coverImageUrl}
          alt={`Cover of ${title}`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth <= 1 && e.currentTarget.naturalHeight <= 1) {
              setImgError(true);
            }
          }}
          className="h-full w-full object-cover"
        />
        <span
          aria-hidden="true"
          className="book-spine-crease pointer-events-none absolute inset-0"
        />
      </div>
    );
  }

  const cloth = CLOTH_BINDINGS[hashTitle(title || 'Readly')];
  const isCompact = size === 'xs';
  const isLarge = size === 'lg';

  return (
    <div
      style={{ backgroundColor: cloth.bg }}
      className={`relative flex shrink-0 flex-col justify-between overflow-hidden text-left ${edgeClass} ${
        isLarge ? 'p-4' : isCompact ? 'p-1.5' : 'p-2.5'
      } ${className}`}
    >
      {/* Realistic hardcover spine crease & subtle sheen */}
      <span
        aria-hidden="true"
        className="book-spine-crease pointer-events-none absolute inset-0"
      />

      {/* Subtle embossed brass inner frame */}
      {!isCompact && (
        <span
          aria-hidden="true"
          style={{ borderColor: cloth.rule }}
          className={`pointer-events-none absolute rounded-[2px] border ${
            isLarge ? 'inset-2.5 left-3.5' : 'inset-1.5 left-2'
          }`}
        />
      )}

      {isCompact ? (
        <span
          aria-hidden="true"
          className="relative ml-0.5 block h-[2px] w-4 rounded-full"
          style={{ backgroundColor: cloth.rule }}
        />
      ) : (
        <span
          aria-hidden="true"
          style={{ backgroundColor: cloth.rule }}
          className={`relative ml-1 block rounded-full ${isLarge ? 'h-[1.5px] w-8' : 'h-[1px] w-5'}`}
        />
      )}

      <div className={`relative overflow-hidden ${isCompact ? 'ml-0.5' : 'ml-1'}`}>
        <p
          style={{ color: cloth.text }}
          className={`font-display font-medium leading-tight ${
            isLarge
              ? 'line-clamp-4 text-lg'
              : isCompact
              ? 'line-clamp-2 text-[8.5px]'
              : 'line-clamp-3 text-[11px]'
          }`}
        >
          {title}
        </p>
        {!isCompact && author && (
          <p
            style={{ color: cloth.sub }}
            className={`truncate font-sans ${
              isLarge ? 'mt-2 text-xs italic' : 'mt-1 text-[9px]'
            }`}
          >
            {author}
          </p>
        )}
      </div>

      {!isCompact && (
        <span
          aria-hidden="true"
          style={{ backgroundColor: cloth.rule }}
          className={`relative ml-1 block rounded-full ${isLarge ? 'h-[1.5px] w-12' : 'h-[1px] w-4'}`}
        />
      )}
    </div>
  );
}
