import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected rendering issue occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('Engi Premium ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090A0D] text-[#F2EBDD] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#18191C] border border-[#303034] rounded-xl p-6 space-y-4">
            <h1 className="font-display text-2xl text-[#E8D19A]">Something went wrong</h1>
            <p className="text-sm text-[#A7A29A] leading-relaxed">
              Engi Premium encountered an unexpected screen error. Your local study progress in IndexedDB remains safely preserved.
            </p>
            <p className="text-xs font-mono text-[#CF6666] bg-[#111214] border border-[#303034] rounded-lg p-3">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-lg bg-[#D6B15A] text-[#090A0D] font-semibold text-sm hover:bg-[#E8D19A] transition-colors cursor-pointer"
            >
              Reload Engi Premium
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
