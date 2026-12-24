import { memo, useState } from 'react';
import { DEFAULT_LOGO_PATH } from '../utils/storage';
import type { FestivalTheme } from '../utils/festivalTheme';

interface BrandLogoProps {
  customLogo: string | null;
  appName: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  festivalTheme?: FestivalTheme;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'w-7 h-7 rounded-lg',
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-11 h-11 rounded-xl',
  lg: 'w-16 h-16 rounded-2xl',
  xl: 'w-24 h-24 rounded-3xl',
};

const BADGE_SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'hidden',
  sm: 'w-4 h-4 -bottom-1 -right-1',
  md: 'w-5 h-5 -bottom-1 -right-1',
  lg: 'w-7 h-7 -bottom-1.5 -right-1.5',
  xl: 'w-9 h-9 -bottom-2 -right-2',
};

const SIZE_PX: Record<NonNullable<BrandLogoProps['size']>, number> = {
  xs: 28,
  sm: 36,
  md: 44,
  lg: 64,
  xl: 96,
};

function FestivalEmblemIcon({ theme }: { theme: FestivalTheme }) {
  switch (theme.badgeIcon) {
    case 'diya':
      return (
        <svg viewBox="0 0 24 24" className="w-3/4 h-3/4" aria-hidden="true">
          <path d="M5 14c0 3.6 3.1 6 7 6s7-2.4 7-6H5z" fill={theme.accentLight} />
          <path
            d="M12 3.5c2.6 3.2 3.5 5.4 3.5 7.2a3.5 3.5 0 1 1-7 0c0-1.8.9-4 3.5-7.2z"
            fill={theme.accent}
          />
        </svg>
      );
    case 'kite':
      return (
        <svg viewBox="0 0 24 24" className="w-3/4 h-3/4" aria-hidden="true">
          <polygon
            points="12,2.5 20.5,11.5 12,20.5 3.5,11.5"
            fill={theme.accent}
            stroke={theme.accentLight}
            strokeWidth="1.5"
          />
          <path d="M12 2.5v18M3.5 11.5h17" stroke={theme.accentLight} strokeWidth="1.2" />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 24 24" className="w-3/4 h-3/4" aria-hidden="true">
          <path
            d="M15.8 4.2a7.5 7.5 0 1 0 4.2 12.2A5.8 5.8 0 1 1 15.8 4.2z"
            fill={theme.accentLight}
          />
          <circle cx="17" cy="7.5" r="1.4" fill={theme.accent} />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 24 24" className="w-3/4 h-3/4" aria-hidden="true">
          <polygon
            points="12,2.5 14.8,8.5 21.4,9.2 16.5,13.6 17.9,20.2 12,16.9 6.1,20.2 7.5,13.6 2.6,9.2 9.2,8.5"
            fill={theme.accentLight}
            stroke={theme.accent}
            strokeWidth="1.3"
          />
        </svg>
      );
    case 'tricolor':
      return (
        <svg viewBox="0 0 24 24" className="w-3/4 h-3/4" aria-hidden="true">
          <rect x="2.5" y="4.5" width="19" height="4.8" rx="1.2" fill="#FF9933" />
          <rect x="2.5" y="9.6" width="19" height="4.8" fill="#FFFFFF" />
          <circle cx="12" cy="12" r="1.9" fill="none" stroke="#1D4ED8" strokeWidth="1.1" />
          <rect x="2.5" y="14.7" width="19" height="4.8" rx="1.2" fill="#138808" />
        </svg>
      );
    case 'lotus':
      return (
        <svg viewBox="0 0 24 24" className="w-3/4 h-3/4" aria-hidden="true">
          <path
            d="M12 4.5c2.2 3 3.2 5.7 3.2 8.2a3.2 3.2 0 1 1-6.4 0c0-2.5 1-5.2 3.2-8.2z"
            fill={theme.accentLight}
          />
          <path
            d="M6.2 11c2.5.4 4.2 2.4 5 5.6-2.8-.2-5-1.9-5-5.6zM17.8 11c-2.5.4-4.2 2.4-5 5.6 2.8-.2 5-1.9 5-5.6z"
            fill={theme.accent}
          />
        </svg>
      );
    case 'spark':
    default:
      return (
        <svg viewBox="0 0 24 24" className="w-3/4 h-3/4" aria-hidden="true">
          <path
            d="M12 2.5l2.1 6.3L20.5 11l-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.2L12 2.5z"
            fill={theme.accentLight}
            stroke={theme.accent}
            strokeWidth="1.2"
          />
        </svg>
      );
  }
}

export const BrandLogo = memo(function BrandLogo({
  customLogo,
  appName,
  size = 'md',
  festivalTheme,
  className = '',
}: BrandLogoProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const src = customLogo || DEFAULT_LOGO_PATH;
  const px = SIZE_PX[size];
  const isFestive = Boolean(festivalTheme && festivalTheme.id !== 'default');
  const showBadge = isFestive && size !== 'xs';

  return (
    <div className={`relative shrink-0 inline-flex ${className}`}>
      <div
        className={`relative overflow-hidden flex items-center justify-center border-2 transition-colors duration-300 ${SIZE_CLASSES[size]}`}
        style={{
          backgroundColor: festivalTheme?.bg ?? 'var(--fest-bg)',
          borderColor: festivalTheme?.accent ?? 'var(--fest-accent)',
          boxShadow:
            size === 'lg' || size === 'xl'
              ? `0 0 26px ${festivalTheme?.glowRgba ?? 'var(--fest-glow)'}`
              : isFestive
                ? `0 0 12px ${festivalTheme?.glowRgba ?? 'var(--fest-glow)'}`
                : undefined,
        }}
      >
        {!imageFailed ? (
          <img
            src={src}
            alt={`${appName} emblem logo`}
            width={px}
            height={px}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <svg
            viewBox="0 0 64 64"
            className="w-4/5 h-4/5"
            style={{ color: festivalTheme?.accentLight ?? 'var(--fest-accent-light)' }}
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M32 6L52 14V31C52 44.5 43.2 54.4 32 58C20.8 54.4 12 44.5 12 31V14L32 6Z"
              stroke="currentColor"
              strokeWidth="2.5"
            />
            <path
              d="M39 22.5C39 19.5 36 17.5 31.8 17.5C27.5 17.5 24.5 19.6 24.5 22.8C24.5 26 27.2 27.5 32.5 29C37.8 30.5 40.5 32.5 40.5 36.2C40.5 40.2 36.8 43 31.5 43C26.5 43 23.2 40.5 23 37"
              stroke="currentColor"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* Subtle festival accent sheen along top edge */}
        {isFestive && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `linear-gradient(155deg, ${festivalTheme?.glowRgba} 0%, transparent 45%)`,
            }}
          />
        )}
      </div>

      {/* Crisp corner festival emblem badge */}
      {showBadge && festivalTheme && (
        <span
          data-testid="logo-festival-badge"
          title={`${festivalTheme.name} Theme Active`}
          aria-label={`${festivalTheme.name} emblem`}
          className={`absolute flex items-center justify-center rounded-full border shadow-lg ${BADGE_SIZE_CLASSES[size]}`}
          style={{
            backgroundColor: festivalTheme.surface,
            borderColor: festivalTheme.accentLight,
          }}
        >
          <FestivalEmblemIcon theme={festivalTheme} />
        </span>
      )}
    </div>
  );
});
