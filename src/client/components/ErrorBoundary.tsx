import { Component, type ReactNode } from 'react';

type Props = {
  resetKey?: string | number | null;
  children: ReactNode;
};

type State = {
  error: Error | null;
};

function isChunkLoadError(error: Error): boolean {
  return (
    error.name === 'ChunkLoadError' ||
    /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
      error.message,
    )
  );
}

// Catches render and lazy-chunk load errors so a failed download shows recovery UI instead of a blank screen.
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidUpdate(prevProps: Props): void {
    if (this.state.error !== null && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  private readonly retry = () => {
    const { error } = this.state;
    if (error !== null && isChunkLoadError(error)) {
      window.location.reload();
      return;
    }
    this.setState({ error: null });
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (error === null) return this.props.children;
    const chunkFailed = isChunkLoadError(error);
    return (
      <main className="grid min-h-dvh place-items-center bg-surface px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-10">
        <div role="alert" className="grid justify-items-center gap-4 text-center">
          <div className="grid gap-1">
            <p className="text-[20px] font-semibold text-ink">Unable to Load</p>
            <p className="max-w-xs text-[15px] text-ink-secondary">
              {chunkFailed
                ? 'A newer version of the app may be available, or the connection was interrupted.'
                : error.message || 'Something went wrong.'}
            </p>
          </div>
          <button
            type="button"
            onClick={this.retry}
            className="inline-flex h-10 items-center justify-center rounded-full bg-surface-subtle px-5 text-[15px] font-medium text-ink active:opacity-70"
          >
            {chunkFailed ? 'Reload' : 'Try Again'}
          </button>
        </div>
      </main>
    );
  }
}
