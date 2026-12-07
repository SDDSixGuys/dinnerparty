import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/** Last-resort fallback. Sits outside the providers, so it styles itself with the theme's CSS
 * variables (already applied by theme-boot.js) rather than context. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh flex-col items-center justify-center bg-bg p-8 text-center text-fg">
          <h1 className="text-2xl font-semibold">Something went wrong</h1>
          <p className="mt-2 mb-6 text-muted">Reload the page to pick up where you left off.</p>
          <button
            onClick={() => window.location.reload()}
            className="min-h-11 rounded-xl bg-btn px-6 font-semibold text-btn-fg"
          >
            Reload page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
