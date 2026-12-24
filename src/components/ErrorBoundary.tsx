import { Component, type ErrorInfo, type ReactNode } from 'react';
import { attemptOneTimeChunkRecovery, recordIncident } from '../utils/selfHealing';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  recoveryAttempts: number;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, recoveryAttempts: 0 };

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    const message = error?.message || error?.name || 'Unexpected UI error';
    if (attemptOneTimeChunkRecovery(message)) {
      return;
    }
    recordIncident({
      source: 'react_boundary',
      message,
      autoRecovered: this.state.recoveryAttempts < 1,
    });
    console.error('App runtime boundary caught error:', error, info.componentStack);

    // Attempt one silent soft recovery automatically before showing the fallback card
    if (this.state.recoveryAttempts < 1) {
      window.setTimeout(() => {
        this.setState((prev) => ({
          hasError: false,
          recoveryAttempts: prev.recoveryAttempts + 1,
        }));
      }, 150);
    }
  }

  private handleTryAgain = (): void => {
    this.setState({ hasError: false });
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleClearCacheAndReload = async (): Promise<void> => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
    } catch {
      // Ignore cleanup errors and reload anyway
    }
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="min-h-dvh w-full festive-bg festive-wash text-[#F4F6FA] flex items-center justify-center p-6">
        <div className="w-full max-w-sm rounded-2xl bg-[var(--fest-surface)] border border-[var(--fest-accent)]/40 p-6 text-center space-y-4 shadow-2xl">
          <h1
            className="text-lg font-bold tracking-[0.08em] festive-accent-text"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            MR SOLANKI AI
          </h1>
          <p className="text-sm text-[#CBD5E1] leading-relaxed">
            App ma ek nani technical error aavi hati ane auto-recovery chalavyu che. Tamaro data
            surakshit che — niche button par tap karine turant continue karo.
          </p>
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleTryAgain}
              className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-sm font-bold hover:brightness-105 transition-all"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[44px] px-4 rounded-xl border border-white/20 text-xs font-semibold text-[#F4DE96] hover:bg-white/5 transition-colors"
            >
              Reload App
            </button>
            <button
              type="button"
              onClick={() => void this.handleClearCacheAndReload()}
              className="w-full min-h-[42px] px-4 rounded-xl border border-white/10 text-xs font-medium text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-white/5 transition-colors"
            >
              Clear Cache &amp; Fix App
            </button>
          </div>
        </div>
      </main>
    );
  }
}
