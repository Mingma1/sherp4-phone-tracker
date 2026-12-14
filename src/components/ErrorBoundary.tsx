import { Component, type ErrorInfo } from 'react';

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches render errors so a single bad record cannot leave a blank black
 * screen. Data stays in Firestore; reloading is always safe.
 */
export default class ErrorBoundary extends Component<any, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled render error:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return (this as any).props.children;

    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-8 text-center">
        <img
          src="/icons/icon-192.png"
          alt="SHERP4"
          className="w-14 h-14 rounded-2xl mb-6 object-cover"
        />
        <h1 className="text-xl font-black tracking-tight">Something went wrong on this screen</h1>
        <p className="text-sm text-white/40 mt-3 max-w-sm leading-relaxed">
          Your inventory is stored in Firestore and has not been changed. Reload to try again.
        </p>
        <p className="text-[10px] font-mono text-red-400/70 mt-4 max-w-sm break-words">
          {this.state.error.message}
        </p>
        <button
          onClick={() => window.location.reload()}
          className="mt-8 px-6 py-3.5 bg-emerald-500 text-black rounded-xl font-black uppercase text-xs tracking-widest hover:bg-emerald-400 transition-colors"
        >
          Reload app
        </button>
      </div>
    );
  }
}
