import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let msg = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(msg);
      if (parsed && typeof parsed.error === 'string') {
        msg = `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: msg };
  }

  componentDidCatch(error: Error) {
    console.error('Application boundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen flex items-center justify-center p-6"
          style={{ backgroundColor: 'var(--site-bg)', color: 'var(--site-text)' }}
        >
          <div
            className="max-w-lg w-full p-8 border rounded-lg"
            style={{
              backgroundColor: 'var(--site-surface)',
              borderColor: 'var(--site-border)',
            }}
          >
            <h1 className="font-display text-2xl font-semibold mb-3" style={{ color: 'var(--site-heading)' }}>
              Something interrupted this view
            </h1>
            <p className="text-sm mb-6 leading-relaxed" style={{ color: 'var(--site-muted)' }}>
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="px-5 py-2.5 text-sm font-medium rounded-md transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--site-btn-bg)',
                color: 'var(--site-btn-text)',
              }}
            >
              Return Home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
