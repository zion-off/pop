import type { ReactNode } from 'react';

export function ErrorText({ message }: { message: string | null }) {
  return message === null ? null : (
    <p role="alert" className="error">
      {message}
    </p>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

type RetryProps = { error: string; onRetry: () => void };

export function LoadFailure({ error, onRetry }: RetryProps) {
  return (
    <div>
      <ErrorText message={error} />
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}
