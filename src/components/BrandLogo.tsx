import { memo, useState } from 'react';
import { DEFAULT_LOGO_PATH } from '../utils/storage';

interface BrandLogoProps {
  customLogo: string | null;
  appName: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'w-7 h-7 rounded-lg',
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-11 h-11 rounded-xl',
  lg: 'w-16 h-16 rounded-2xl shadow-[0_0_20px_rgba(212,175,55,0.14)]',
  xl: 'w-24 h-24 rounded-3xl shadow-[0_0_20px_rgba(212,175,55,0.14)]',
};

const SIZE_PX: Record<NonNullable<BrandLogoProps['size']>, number> = {
  xs: 28,
  sm: 36,
  md: 44,
  lg: 64,
  xl: 96,
};

export const BrandLogo = memo(function BrandLogo({
  customLogo,
  appName,
  size = 'md',
  className = '',
}: BrandLogoProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const src = customLogo || DEFAULT_LOGO_PATH;
  const px = SIZE_PX[size];

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-[#060D1F] border border-[#D4AF37]/45 flex items-center justify-center ${SIZE_CLASSES[size]} ${className}`}
    >
      {!imageFailed ? (
        <img
          src={src}
          alt={`${appName} golden emblem logo`}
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
          className="w-4/5 h-4/5 text-[#E5C158]"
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
    </div>
  );
});
