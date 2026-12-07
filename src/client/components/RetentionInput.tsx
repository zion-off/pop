import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { retentionDaysSchema } from '../../shared/schemas.ts';
import { useAction } from '../hooks.ts';
import { ErrorBanner } from './ui.tsx';

type Props = {
  label: string;
  value: number | null;
  // When true an empty field means "use the default" and is saved as null.
  allowDefault: boolean;
  defaultDays: number;
  onSave: (days: number | null) => Promise<void>;
};

const SAVE_DELAY_MS = 700;

function parseDraft(draft: string, allowDefault: boolean): number | null | undefined {
  if (draft.trim() === '') return allowDefault ? null : undefined;
  const parsed = retentionDaysSchema.safeParse(Number(draft));
  return parsed.success ? parsed.data : undefined;
}

export function RetentionInput({ label, value, allowDefault, defaultDays, onSave }: Props) {
  const inputId = useId();
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  const action = useAction();
  const parsed = parseDraft(draft, allowDefault);
  const validationError = parsed === undefined ? 'Enter a whole number of days from 1.' : undefined;

  const saved = useRef(value);
  const latest = useRef({ parsed, onSave, run: action.run });
  latest.current = { parsed, onSave, run: action.run };

  const flush = useCallback(() => {
    const { parsed: days, onSave: save, run } = latest.current;
    if (days === undefined || days === saved.current) return;
    const previous = saved.current;
    saved.current = days;
    void run(async () => {
      try {
        await save(days);
      } catch (failure) {
        saved.current = previous;
        throw failure;
      }
    });
  }, []);

  useEffect(() => {
    const timer = setTimeout(flush, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, flush]);

  // Don't lose an edit that is still waiting out the delay when the user navigates away.
  useEffect(() => flush, [flush]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    flush();
  };

  return (
    <form onSubmit={submit} className="relative grid gap-2">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={inputId} className="text-[15px] text-ink">
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <input
            id={inputId}
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={draft}
            placeholder={allowDefault ? String(defaultDays) : undefined}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={flush}
            className={`w-14 [appearance:textfield] bg-transparent py-0.5 text-right text-[16px] caret-accent tabular-nums outline-none placeholder:text-ink-tertiary [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${validationError !== undefined ? 'text-danger' : 'text-ink'}`}
          />
          <span className="text-[15px] text-ink-secondary">days</span>
        </div>
      </div>
      {validationError !== undefined && (
        <p className="absolute top-full right-0 mt-0.5 text-[12px] leading-none text-danger">
          {validationError}
        </p>
      )}
      <ErrorBanner message={action.error} />
    </form>
  );
}
