import { useEffect, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { CaretLeftIcon, EyeIcon, EyeSlashIcon, WarningIcon } from '@phosphor-icons/react';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { GlassInput, GlassInputError } from '@/components/liquid-glass/glass-input';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { toast } from '@/components/liquid-glass/glass-toast';
import { Switch as GlassSwitch } from '@/components/liquid-glass/controls/Switch';
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';
type ButtonSize = 'sm' | 'base' | 'lg';

// Panels are flat, so every button is tinted glass: clear glass would read as a grey pill.
const BUTTON_TONE_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent',
  secondary: 'bg-surface-subtle text-ink',
  ghost: 'bg-surface-subtle text-ink',
  destructive: 'bg-danger text-on-accent',
};

// sm is a 32px button in a section title; base is 40px (header rows); lg is 48px (a form's main action).
const BUTTON_SIZES = { sm: 'sm', base: 'md', lg: 'lg' } as const;
const ICON_ONLY_WIDTHS = { sm: 'w-8', base: 'w-10', lg: 'w-12' } as const;

type ButtonProps = Omit<ComponentPropsWithoutRef<'button'>, 'className' | 'onClick'> & {
  onClick?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconOnly?: boolean;
  loading?: boolean;
  className?: string;
};

export function Button({
  variant = 'secondary',
  size = 'base',
  iconOnly = false,
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <GlassButton
      type={type}
      material="tinted"
      size={BUTTON_SIZES[size]}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${BUTTON_TONE_CLASSES[variant]} ${iconOnly ? `${ICON_ONLY_WIDTHS[size]} !px-0` : ''} ${className}`}
      {...rest}
    >
      {children}
    </GlassButton>
  );
}

type FieldInputProps = Omit<
  ComponentPropsWithoutRef<'input'>,
  'onChange' | 'className' | 'size' | 'value' | 'defaultValue'
> & {
  value?: string;
  label?: string;
  error?: string;
  onValueChange: (value: string) => void;
  end?: ReactNode;
  className?: string;
};

// Panels are flat, so the field is tinted glass on the subtle surface.
export function FieldInput({
  label,
  error,
  onValueChange,
  end,
  className = '',
  type,
  value,
  ...rest
}: FieldInputProps) {
  return (
    <Field invalid={error !== undefined} className="grid gap-1.5">
      {label !== undefined && (
        <FieldLabel className="px-1 text-[13px] text-ink-secondary">{label}</FieldLabel>
      )}
      <GlassInput
        size="lg"
        material="tinted"
        type={type}
        value={value}
        onValueChange={onValueChange}
        end={end}
        clearable={end === undefined}
        clearLabel="Clear"
        className={`w-full bg-surface-subtle text-ink ${className}`}
        {...rest}
      />
      {error !== undefined && (
        <GlassInputError match={true} hideAfter={0}>
          {error}
        </GlassInputError>
      )}
    </Field>
  );
}

type SecretInputProps = Omit<FieldInputProps, 'type' | 'end'>;

export function SecretInput(props: SecretInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <FieldInput
      {...props}
      type={visible ? 'text' : 'password'}
      end={
        <button
          type="button"
          aria-label={visible ? 'Hide value' : 'Show value'}
          onClick={() => setVisible((prev) => !prev)}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-ink-secondary active:opacity-60"
        >
          {visible ? <EyeSlashIcon size={18} /> : <EyeIcon size={18} />}
        </button>
      }
    />
  );
}

export type SegmentOption<T extends string> = { value: T; label: string };

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'base',
  ariaLabel,
}: {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  size?: 'sm' | 'base';
  ariaLabel?: string;
}) {
  return (
    <GlassTabs
      aria-label={ariaLabel ?? 'Options'}
      options={options}
      value={value}
      onValueChange={onChange}
      size={size === 'sm' ? 'md' : 'lg'}
    />
  );
}

type StatusTone = 'success' | 'warning' | 'danger' | 'neutral';

const DOT_CLASSES: Record<StatusTone, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  neutral: 'bg-ink-tertiary',
};

export function StatusDot({ tone, label }: { tone: StatusTone; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-secondary">
      <span aria-hidden="true" className={`size-2 rounded-full ${DOT_CLASSES[tone]}`} />
      {label}
    </span>
  );
}

// Errors from an action arrive as a toast. A new failure shows a new toast.
export function ErrorBanner({ message }: { message: string | null }) {
  useEffect(() => {
    if (message === null) return;
    const id = toast.error(message);
    return () => toast.dismiss(id);
  }, [message]);
  return null;
}

export function InfoBanner({ message }: { message: string | null }) {
  if (message === null) return null;
  return (
    <p role="status" className="text-[13px] text-ink-secondary">
      {message}
    </p>
  );
}

type GroupSectionProps = {
  title?: string;
  headerAction?: ReactNode;
  children: ReactNode;
};

export function GroupSection({ title, headerAction, children }: GroupSectionProps) {
  return (
    <section className="grid min-w-0 gap-1.5">
      {title !== undefined && (
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[14px] font-medium text-ink-secondary">{title}</h2>
          {headerAction}
        </div>
      )}
      <div className="-mx-4 min-w-0 border-t border-hairline px-4">{children}</div>
    </section>
  );
}

type RetryProps = { error: string; onRetry: () => void };

export function InlineLoadFailure({ error, onRetry }: RetryProps) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3 text-[13px]">
      <span className="text-ink-secondary">{error}</span>
      <button type="button" onClick={onRetry} className="shrink-0 text-accent active:opacity-60">
        Try Again
      </button>
    </div>
  );
}

// Modeled on iOS "content unavailable" screens: quiet glyph, title, description, text button.
export function LoadFailure({ error, onRetry }: RetryProps) {
  return (
    <div className="grid justify-items-center gap-4 py-16 text-center">
      <WarningIcon size={44} className="text-ink-tertiary" />
      <div className="grid gap-1">
        <p className="text-[20px] font-semibold text-ink">Unable to Load</p>
        <p className="max-w-xs text-[15px] text-ink-secondary">{error}</p>
      </div>
      <Button onClick={onRetry}>Try Again</Button>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid justify-items-center gap-3 py-14 text-center">
      <div className="grid gap-1">
        <p className="text-[16px] font-semibold text-ink">{title}</p>
        <p className="max-w-xs text-[14px] text-ink-secondary">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function SkeletonBar({ width, height }: { width: string; height: number }) {
  return (
    <div
      aria-hidden="true"
      style={{ width, height }}
      className="relative overflow-hidden rounded-[3px] bg-surface-subtle"
    >
      <div className="absolute inset-0 animate-[shimmer_1.4s_infinite_ease-in-out] bg-linear-to-r from-transparent via-tint to-transparent motion-reduce:animate-none" />
    </div>
  );
}

const NOTIFICATION_SKELETON_WIDTHS = [
  ['48%', '92%', '68%', '34%'],
  ['62%', '86%', '54%', '28%'],
  ['42%', '95%', '74%', '38%'],
  ['55%', '88%', '60%', '30%'],
] as const;

const CHANNEL_SKELETON_WIDTHS = [
  ['38%', '56%'],
  ['52%', '64%'],
  ['44%', '48%'],
] as const;

export function NotificationSkeletonRows({ count = 4 }: { count?: number }) {
  const rows = NOTIFICATION_SKELETON_WIDTHS.slice(0, count);
  return (
    <>
      {rows.map(([titleW, line1W, line2W, metaW], index) => (
        <li key={index} className="grid gap-1 px-4 py-3.5" aria-hidden="true">
          <div className="grid gap-0.5">
            <div className="flex h-[22px] items-center">
              <SkeletonBar width={titleW} height={14} />
            </div>
            <div className="flex h-[21px] items-center">
              <SkeletonBar width={line1W} height={13} />
            </div>
            <div className="flex h-[21px] items-center">
              <SkeletonBar width={line2W} height={13} />
            </div>
          </div>
          <div className="flex h-[18px] items-center">
            <SkeletonBar width={metaW} height={11} />
          </div>
        </li>
      ))}
    </>
  );
}

export function NotificationListSkeleton() {
  return (
    <ul
      role="status"
      aria-label="Loading notifications"
      className="-mx-4 divide-y divide-hairline border-y border-hairline"
    >
      <NotificationSkeletonRows count={4} />
    </ul>
  );
}

export function ChannelListSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <ul
      role="status"
      aria-label="Loading channels"
      className="-mx-4 divide-y divide-hairline border-y border-hairline"
    >
      {CHANNEL_SKELETON_WIDTHS.map(([nameW, metaW], index) => (
        <li key={index} className="grid gap-0.5 px-4 py-3.5" aria-hidden="true">
          <div className="flex h-[22px] items-center">
            <SkeletonBar width={nameW} height={14} />
          </div>
          {!compact && (
            <div className="flex h-[19px] items-center">
              <SkeletonBar width={metaW} height={12} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

type SubpageHeaderProps = {
  title: string;
  backLabel: string;
  onBack: () => void;
  action?: ReactNode;
};

export function SubpageHeader({ title, backLabel, onBack, action }: SubpageHeaderProps) {
  return (
    <div className="grid min-h-11 grid-cols-[1fr_auto_1fr] items-center gap-2">
      <div className="flex justify-start">
        <Button variant="ghost" iconOnly aria-label={backLabel} onClick={onBack}>
          <CaretLeftIcon size={22} />
        </Button>
      </div>
      <h2 className="min-w-0 truncate text-center text-[17px] leading-none font-semibold text-ink">
        {title}
      </h2>
      <div className="flex justify-end">{action}</div>
    </div>
  );
}

export type ConfirmRequest = {
  title: string;
  description?: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
};

// An alert for what cannot be taken back. The dialog stays open while onConfirm runs; a failure
// arrives as a toast. The last request is kept so the text survives the exit animation.
export function useConfirm() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const [open, setOpen] = useState(false);

  const ask = (next: ConfirmRequest) => {
    setRequest(next);
    setOpen(true);
  };

  const dialog = (
    <GlassDialog alert open={open} onOpenChange={setOpen}>
      <GlassDialogContent>
        <GlassDialogTitle>{request?.title}</GlassDialogTitle>
        {request?.description !== undefined && (
          <GlassDialogDescription>{request.description}</GlassDialogDescription>
        )}
        <GlassDialogFooter>
          <GlassDialogClose>Cancel</GlassDialogClose>
          <GlassDialogClose
            variant="solid"
            action={async () => {
              try {
                await request?.onConfirm();
              } catch (failure) {
                toast.error(failure instanceof Error ? failure.message : 'Something went wrong.');
              }
            }}
          >
            {request?.confirmLabel}
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );

  return { ask, dialog };
}

type FormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  submitLabel: string;
  canSubmit: boolean;
  onSubmit: () => Promise<void>;
  children: ReactNode;
};

// A short form that holds the page. It stays open while onSubmit runs; if that fails it shows a
// toast and opens again with the text as it was.
export function FormDialog({
  open,
  onOpenChange,
  title,
  submitLabel,
  canSubmit,
  onSubmit,
  children,
}: FormDialogProps) {
  const submitButton = useRef<HTMLButtonElement>(null);
  const failed = useRef(false);

  const handleOpenChange = (next: boolean) => {
    if (!next && failed.current) {
      failed.current = false;
      onOpenChange(true);
      return;
    }
    onOpenChange(next);
  };

  return (
    <GlassDialog open={open} onOpenChange={handleOpenChange}>
      <GlassDialogContent>
        <GlassDialogTitle>{title}</GlassDialogTitle>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (canSubmit) submitButton.current?.click();
          }}
          className="grid gap-4"
        >
          {children}
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose
              ref={submitButton}
              variant="solid"
              disabled={!canSubmit}
              action={async () => {
                try {
                  await onSubmit();
                } catch (failure) {
                  failed.current = true;
                  toast.error(failure instanceof Error ? failure.message : 'Something went wrong.');
                }
              }}
            >
              {submitLabel}
            </GlassDialogClose>
          </GlassDialogFooter>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}

export function DestructiveActionRow({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button variant="destructive" size="lg" disabled={disabled} onClick={onClick}>
      {label}
    </Button>
  );
}

type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label: string;
};

export function Switch({ checked, onChange, disabled = false, label }: SwitchProps) {
  // The visible name sits beside the switch in the page; the kit's own label would repeat it.
  return (
    <label className="inline-flex">
      <span className="sr-only">{label}</span>
      <GlassSwitch
        label=""
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        color="#34c759"
      />
    </label>
  );
}
