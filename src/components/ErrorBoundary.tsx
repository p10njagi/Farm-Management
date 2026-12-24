import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center px-6 py-12 relative">
          <div className="glass-backdrop" aria-hidden="true">
            <span className="glass-orb glass-orb-1" />
            <span className="glass-orb glass-orb-2" />
            <span className="glass-orb glass-orb-3" />
          </div>
          <div className="glass-panel max-w-lg w-full rounded-2xl p-8 relative z-10">
            <div className="flex items-center gap-3 text-[#B42318] mb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h1 className="text-lg font-semibold font-display text-[#141D17]">
                Unable to render this view
              </h1>
            </div>
            <p className="text-sm text-[#46574C] leading-relaxed mb-6 break-words">
              {this.state.message.startsWith('{')
                ? 'A database permission or validation rule blocked the last request. Check your session or reload to retry.'
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="glass-btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white rounded-lg transition-all cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
