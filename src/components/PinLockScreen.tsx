import { useCallback, useEffect, useState } from 'react';
import { Delete, Lock, ShieldCheck } from './Icons';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { DEFAULT_PIN, validatePinAttempt } from '../utils/storage';
import type { FestivalTheme } from '../utils/festivalTheme';

interface PinLockScreenProps {
  appName: string;
  customLogo: string | null;
  expectedPin: string;
  festivalTheme?: FestivalTheme;
  onUnlock: () => void;
}

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function PinLockScreen({
  appName,
  customLogo,
  expectedPin,
  festivalTheme,
  onUnlock,
}: PinLockScreenProps) {
  const [enteredPin, setEnteredPin] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);

  const submitPin = useCallback(
    (candidate: string) => {
      if (validatePinAttempt(candidate, expectedPin)) {
        setErrorMessage(null);
        onUnlock();
      } else {
        setErrorMessage('Incorrect PIN. Please try again.');
        setIsShaking(true);
        window.setTimeout(() => {
          setIsShaking(false);
          setEnteredPin('');
        }, 360);
      }
    },
    [expectedPin, onUnlock]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (isShaking) return;
      setErrorMessage(null);
      setEnteredPin((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          window.setTimeout(() => submitPin(next), 90);
        }
        return next;
      });
    },
    [isShaking, submitPin]
  );

  const handleBackspace = useCallback(() => {
    if (isShaking) return;
    setErrorMessage(null);
    setEnteredPin((prev) => prev.slice(0, -1));
  }, [isShaking]);

  const handleClear = useCallback(() => {
    if (isShaking) return;
    setErrorMessage(null);
    setEnteredPin('');
  }, [isShaking]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        handleDigit(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        handleBackspace();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBackspace, handleClear, handleDigit]);

  const isUsingDefaultPin = expectedPin === DEFAULT_PIN;

  return (
    <main
      className="min-h-dvh w-full festive-bg festive-wash text-[#F4F6FA] flex flex-col items-center justify-center px-5 py-8 relative overflow-hidden"
    >
      <div className="w-full max-w-sm flex flex-col items-center">
        <BrandLogo
          customLogo={customLogo}
          appName={appName}
          size="xl"
          festivalTheme={festivalTheme}
          className="mb-5"
        />

        <h1
          className="text-2xl sm:text-3xl font-bold tracking-[0.14em] text-center text-balance festive-accent-text"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {appName}
        </h1>

        {festivalTheme && festivalTheme.id !== 'default' && festivalTheme.greeting.gu && (
          <p
            data-testid="pin-festival-greeting"
            className="mt-2 px-3 py-1 rounded-full text-[11px] font-semibold border tracking-wide text-center"
            style={{
              backgroundColor: festivalTheme.surface,
              borderColor: festivalTheme.accent,
              color: festivalTheme.accentLight,
            }}
          >
            {festivalTheme.greeting.en}
          </p>
        )}

        <p className="mt-2 text-sm text-[#94A3B8] text-center flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" style={{ color: festivalTheme?.accent ?? 'var(--fest-accent)' }} aria-hidden="true" />
          <span>
            {typeof window !== 'undefined' &&
            new URLSearchParams(window.location.search).get('owner') === '1'
              ? 'Enter PIN to open Owner Account'
              : 'Enter 4-digit PIN to unlock'}
          </span>
        </p>

        {/* PIN Dot Indicators */}
        <div
          className={`mt-7 flex items-center justify-center gap-4 ${isShaking ? 'animate-shake' : ''}`}
          role="status"
          aria-live="polite"
          aria-label={`${enteredPin.length} of 4 PIN digits entered`}
          data-testid="pin-dots"
        >
          {[0, 1, 2, 3].map((index) => {
            const filled = index < enteredPin.length;
            return (
              <span
                key={index}
                className={`w-4 h-4 rounded-full transition-all duration-150 ${
                  filled
                    ? 'bg-[#E5C158] border border-[#F4DE96] scale-110 shadow-[0_0_12px_rgba(229,193,88,0.55)]'
                    : 'bg-[#0B152C] border border-[#D4AF37]/40'
                }`}
              />
            );
          })}
        </div>

        {/* Error / Status Line */}
        <div className="h-7 mt-3 flex items-center justify-center">
          {errorMessage ? (
            <p className="text-xs font-medium text-rose-300 text-center" role="alert">
              {errorMessage}
            </p>
          ) : isUsingDefaultPin ? (
            <p className="text-xs text-[#94A3B8]/85 text-center tabular-nums">
              Default PIN: 1234
            </p>
          ) : (
            <p className="text-xs text-[#94A3B8]/70 text-center flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]/80" aria-hidden="true" />
              <span>Private local session</span>
            </p>
          )}
        </div>

        {/* 3x4 Numeric Keypad */}
        <div
          className="mt-4 grid grid-cols-3 gap-3 w-full max-w-[276px]"
          role="group"
          aria-label="PIN keypad"
        >
          {KEYPAD_DIGITS.map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              aria-label={`Digit ${digit}`}
              className="h-15 sm:h-16 rounded-2xl bg-[#0B152C] border border-[#D4AF37]/22 text-2xl font-semibold text-[#F4F6FA] tabular-nums flex items-center justify-center transition-colors duration-150 hover:bg-[#122244] hover:border-[#D4AF37]/55 active:bg-[#D4AF37]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear PIN"
            className="h-15 sm:h-16 rounded-2xl bg-transparent border border-[#1E325D] text-xs font-medium text-[#94A3B8] flex items-center justify-center transition-colors duration-150 hover:text-[#F4DE96] hover:border-[#D4AF37]/40 active:bg-[#122244] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
          >
            Clear
          </button>

          <button
            type="button"
            onClick={() => handleDigit('0')}
            aria-label="Digit 0"
            className="h-15 sm:h-16 rounded-2xl bg-[#0B152C] border border-[#D4AF37]/22 text-2xl font-semibold text-[#F4F6FA] tabular-nums flex items-center justify-center transition-colors duration-150 hover:bg-[#122244] hover:border-[#D4AF37]/55 active:bg-[#D4AF37]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
          >
            0
          </button>

          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Delete last digit"
            className="h-15 sm:h-16 rounded-2xl bg-transparent border border-[#1E325D] text-[#94A3B8] flex items-center justify-center transition-colors duration-150 hover:text-[#F4DE96] hover:border-[#D4AF37]/40 active:bg-[#122244] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
          >
            <Delete className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <PWAInstallButton
          appName={appName}
          customLogo={customLogo}
          festivalTheme={festivalTheme}
          variant="subtle"
        />
      </div>
    </main>
  );
}
