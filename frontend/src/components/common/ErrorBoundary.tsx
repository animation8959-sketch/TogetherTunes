import React from 'react';
import { RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Global React Error Boundary styled strictly in the Renvy reference palette
 * so unexpected UI errors recover gracefully instead of showing a blank screen.
 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error) {
    console.error('TogetherTunes UI error:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen bg-ivory text-ink flex items-center justify-center p-6">
        <div className="tt-paper-card rounded-[28px] max-w-md w-full p-8 text-center space-y-4">
          <div className="font-serif italic text-3xl font-semibold text-teal">TogetherTunes</div>
          <h1 className="font-serif text-xl font-semibold">Something hiccuped</h1>
          <p className="text-xs text-ink-muted leading-relaxed">{this.state.message}</p>
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-teal text-ivory text-sm font-semibold hover:bg-teal-cta transition"
          >
            <RefreshCw className="w-4 h-4" /> Reload App
          </button>
        </div>
      </div>
    );
  }
}
