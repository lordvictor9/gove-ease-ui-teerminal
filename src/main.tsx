import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Tier 1 Google Maps Platform Quota Defense (early global listener before React render)
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

class MobileSafeErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected display error',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF8F4] text-[#0C1424] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E7E1D6] rounded-2xl p-6 shadow-lg space-y-4 text-center">
            <h1 className="text-xl font-bold text-[#0C1424]">GovEase Mobile Recovery</h1>
            <p className="text-sm text-[#495466]">
              The page encountered an unexpected browser issue while loading. Tap below to reload cleanly.
            </p>
            {this.state.message && (
              <p className="text-xs font-mono text-[#B91C1C] bg-[#FEE2E2] rounded-lg p-2.5 break-words">
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-3 rounded-xl bg-[#0C1424] text-white text-sm font-semibold cursor-pointer"
            >
              Reload GovEase
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <MobileSafeErrorBoundary>
    <App />
  </MobileSafeErrorBoundary>
);
