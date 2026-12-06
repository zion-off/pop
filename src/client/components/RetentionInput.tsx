import { useState, type FormEvent } from 'react';
import { retentionDaysSchema } from '../../shared/schemas.ts';
import { useAction } from '../hooks.ts';
import { ErrorText } from './ui.tsx';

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
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  const action = useAction();
  const parsed = parseDraft(draft, allowDefault);
  const unchanged = parsed === value;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed === undefined) return;
    void action.run(() => onSave(parsed));
  };

  return (
    <form onSubmit={submit}>
      <label>
        {label}
        <input
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          value={draft}
          placeholder={allowDefault ? `Default (${defaultDays})` : undefined}
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>{' '}
      days
      <button type="submit" disabled={action.pending || parsed === undefined || unchanged}>
        Save
      </button>
      {parsed === undefined && <p className="error">Enter a whole number of days from 1.</p>}
      <ErrorText message={action.error} />
    </form>
  );
}
