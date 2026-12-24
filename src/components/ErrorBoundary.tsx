import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('App runtime boundary caught error:', error, info.componentStack);
  }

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
      <main className="min-h-dvh w-full bg-[#060D1F] text-[#F4F6FA] flex items-center justify-center p-6">
        <div className="w-full max-w-sm rounded-2xl bg-[#0B152C] border border-[#D4AF37]/35 p-6 text-center space-y-4">
          <h1
            className="text-lg font-bold tracking-[0.08em] text-[#F4DE96]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            MR SOLANKI AI
          </h1>
          <p className="text-sm text-[#CBD5E1] leading-relaxed">
            App ma ek nani technical error aavi hati. Niche button par tap karine turant refresh karo.
          </p>
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] text-sm font-bold hover:brightness-105 transition-all"
            >
              Reload App
            </button>
            <button
              type="button"
              onClick={() => void this.handleClearCacheAndReload()}
              className="w-full min-h-[44px] px-4 rounded-xl border border-[#24396B] text-xs font-medium text-[#CBD5E1] hover:text-[#F4DE96] hover:bg-[#101E3D] transition-colors"
            >
              Clear Cache &amp; Fix App
            </button>
          </div>
        </div>
      </main>
    );
  }
}
