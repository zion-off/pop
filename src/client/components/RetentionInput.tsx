import { useId, useState, type FormEvent } from 'react';
import { retentionDaysSchema } from '../../shared/schemas.ts';
import { useAction } from '../hooks.ts';
import { Button, ErrorBanner } from './ui.tsx';

type Props = {
  label: string;
  value: number | null;
  // When true an empty field means "use the default" and is saved as null.
  allowDefault: boolean;
  defaultDays: number;
  onSave: (days: number | null) => Promise<void>;
};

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
  const unchanged = parsed === value;
  const validationError = parsed === undefined ? 'Enter a whole number of days from 1.' : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed === undefined) return;
    void action.run(() => onSave(parsed));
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
            className={`w-14 bg-transparent py-0.5 text-right text-[16px] caret-accent tabular-nums outline-none placeholder:text-ink-tertiary ${validationError !== undefined ? 'text-danger' : 'text-ink'}`}
          />
          <span className="text-[15px] text-ink-secondary">days</span>
          <Button
            type="submit"
            variant="ghost"
            size="sm"
            loading={action.pending}
            disabled={parsed === undefined}
            className={unchanged ? 'invisible' : ''}
            aria-hidden={unchanged}
            tabIndex={unchanged ? -1 : undefined}
          >
            Save
          </Button>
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
