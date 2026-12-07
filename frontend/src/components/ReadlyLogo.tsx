interface ReadlyLogoProps {
  size?: 'sm' | 'md';
  showText?: boolean;
}

export function ReadlyLogo({ size = 'md', showText = true }: ReadlyLogoProps) {
  const boxSize = size === 'sm' ? 'h-7 w-7 rounded-md' : 'h-8 w-8 rounded-lg';
  const iconSize = size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]';

  return (
    <span className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-[var(--ink-primary)]">
      <span
        className={`flex items-center justify-center bg-[var(--accent)] text-white shadow-xs ${boxSize}`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={iconSize}
        >
          {/* Open book silhouette with a crisp bookmark ribbon */}
          <path d="M2 6.5A2.5 2.5 0 0 1 4.5 4H10a2 2 0 0 1 2 2v13.5a1.5 1.5 0 0 0-1.5-1.5H4.5A2.5 2.5 0 0 1 2 15.5v-9Z" />
          <path d="M22 6.5A2.5 2.5 0 0 0 19.5 4H14a2 2 0 0 0-2 2v13.5a1.5 1.5 0 0 1 1.5-1.5h6A2.5 2.5 0 0 0 22 15.5v-9Z" />
          <path d="M16 4v6.5l1.5-1.2 1.5 1.2V4" fill="currentColor" stroke="none" />
        </svg>
      </span>
      {showText && <span>Readly</span>}
    </span>
  );
}
