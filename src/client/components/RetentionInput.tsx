import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { retentionDaysSchema } from '../../shared/schemas.ts';
import { useAction } from '../hooks.ts';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { GlassInput } from '@/components/liquid-glass/glass-input';
import { CheckmarkIcon } from './icons.tsx';
import { ConfirmationStatus, ErrorBanner } from './ui.tsx';
import { useConfirmation } from './useConfirmation.ts';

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
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  const action = useAction();
  const saved = useConfirmation();
  const parsed = parseDraft(draft, allowDefault);
  const validationError = parsed === undefined ? 'Enter a whole number of days from 1.' : undefined;

  const savedDays = useRef(value);
  const latest = useRef({ parsed, onSave, run: action.run, confirm: saved.confirm });
  latest.current = { parsed, onSave, run: action.run, confirm: saved.confirm };

  const flush = useCallback(() => {
    const { parsed: days, onSave: save, run, confirm } = latest.current;
    if (days === undefined || days === savedDays.current) return;
    const previous = savedDays.current;
    savedDays.current = days;
    void run(async () => {
      try {
        await save(days);
        confirm();
      } catch (failure) {
        savedDays.current = previous;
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
      <Field
        invalid={validationError !== undefined}
        className="flex items-center justify-between gap-3"
      >
        <FieldLabel className="text-[15px] text-ink">{label}</FieldLabel>
        <GlassInput
          size="md"
          material="tinted"
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          value={draft}
          placeholder={allowDefault ? String(defaultDays) : undefined}
          onValueChange={setDraft}
          onBlur={flush}
          clearable={false}
          end={
            // The unit turns into a checkmark for a moment once the value is saved.
            saved.confirmed ? (
              <CheckmarkIcon size={16} className="text-ink-secondary" />
            ) : (
              <span className="text-[14px] text-ink-secondary">days</span>
            )
          }
          className="w-28 bg-surface-subtle text-ink"
        />
      </Field>
      {validationError !== undefined && (
        <p role="alert" className="text-right text-[12px] leading-none text-danger">
          {validationError}
        </p>
      )}
      <ConfirmationStatus message={saved.confirmed ? 'Retention saved' : null} />
      <ErrorBanner message={action.error} />
    </form>
  );
}
