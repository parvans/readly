interface ReadlyLogoProps {
  size?: 'sm' | 'md';
  showText?: boolean;
  tone?: 'default' | 'inverted';
}

export function ReadlyLogo({
  size = 'md',
  showText = true,
  tone = 'default',
}: ReadlyLogoProps) {
  const boxSize = size === 'sm' ? 'h-7 w-7 rounded-[7px]' : 'h-8 w-8 rounded-[9px]';
  const iconSize = size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]';
  const isInverted = tone === 'inverted';

  return (
    <span
      className={`inline-flex items-center gap-2.5 font-display text-[1.125rem] font-semibold tracking-tight ${
        isInverted ? 'text-[#FCFBF7]' : 'text-[var(--ink-primary)]'
      }`}
    >
      <span
        className={`flex items-center justify-center transition ${boxSize} ${
          isInverted
            ? 'bg-[#FCFBF7]/15 text-[#FCFBF7] ring-1 ring-[#FCFBF7]/25'
            : 'bg-[var(--accent)] text-[#FCFBF7] shadow-xs dark:text-[#121519]'
        }`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={iconSize}
        >
          <path d="M2 6.5A2.5 2.5 0 0 1 4.5 4H10a2 2 0 0 1 2 2v13.5a1.5 1.5 0 0 0-1.5-1.5H4.5A2.5 2.5 0 0 1 2 15.5v-9Z" />
          <path d="M22 6.5A2.5 2.5 0 0 0 19.5 4H14a2 2 0 0 0-2 2v13.5a1.5 1.5 0 0 1 1.5-1.5h6A2.5 2.5 0 0 0 22 15.5v-9Z" />
          <path
            d="M16 4v6.5l1.5-1.2 1.5 1.2V4"
            fill={isInverted ? '#DBA44E' : '#DBA44E'}
            stroke="none"
          />
        </svg>
      </span>
      {showText && <span>Readly</span>}
    </span>
  );
}
