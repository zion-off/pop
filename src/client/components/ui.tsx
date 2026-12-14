import { useEffect, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { GlassInput, GlassInputError } from '@/components/liquid-glass/glass-input';
import { GlassTextarea } from '@/components/liquid-glass/glass-textarea';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { toast } from '@/components/liquid-glass/glass-toast';
import {
  CheckmarkIcon,
  ChevronBackwardIcon,
  ExclamationmarkTriangleIcon,
  EyeIcon,
  EyeSlashIcon,
  RefreshIcon,
} from './icons.tsx';
import { Switch as GlassSwitch } from '@/components/liquid-glass/controls/Switch';
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog';

type ButtonVariant = 'primary' | 'secondary' | 'tinted' | 'ghost' | 'destructive';
type ButtonSize = 'sm' | 'base' | 'lg';

// Panels are flat, so every button is tinted glass: clear glass would read as a grey pill.
const BUTTON_TONE_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent',
  secondary: 'bg-surface-subtle text-ink',
  // A picked choice: set apart from the solid primary action.
  tinted: 'bg-accent-tint text-accent',
  ghost: 'bg-surface-subtle text-ink',
  destructive: 'bg-danger text-on-accent',
};

// sm is a 32px button in a section title; base is 40px (header rows); lg is 48px (a form's main action).
const BUTTON_SIZES = { sm: 'sm', base: 'md', lg: 'lg' } as const;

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
      size={iconOnly ? 'md' : BUTTON_SIZES[size]}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${BUTTON_TONE_CLASSES[variant]} ${iconOnly ? 'w-10 !px-0' : ''} ${className}`}
      {...rest}
    >
      {children}
    </GlassButton>
  );
}

// Pull to refresh is a touch gesture; wide screens get a button in its place.
export function RefreshButton({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  return (
    <div className="hidden md:block">
      <Button variant="ghost" iconOnly aria-label="Refresh" disabled={busy} onClick={onClick}>
        <span className={busy ? 'animate-spin' : undefined}>
          <RefreshIcon size={20} />
        </span>
      </Button>
    </div>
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

type FieldTextareaProps = Omit<
  ComponentPropsWithoutRef<typeof GlassTextarea>,
  'material' | 'className' | 'onValueChange'
> & {
  label?: string;
  onValueChange: (value: string) => void;
};

// FieldInput's multi-line counterpart: tinted glass on the subtle surface, growing with its text.
export function FieldTextarea({ label, onValueChange, ...rest }: FieldTextareaProps) {
  return (
    <Field className="grid gap-1.5">
      {label !== undefined && (
        <FieldLabel className="px-1 text-[13px] text-ink-secondary">{label}</FieldLabel>
      )}
      <GlassTextarea
        material="tinted"
        autoResize
        onValueChange={onValueChange}
        className="bg-surface-subtle text-ink"
        textareaClassName="max-h-60"
        {...rest}
      />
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
      size={size === 'sm' ? 'sm' : 'md'}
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

// A button's label, which turns into a checkmark and `confirmedLabel` (like "Sent") for a moment.
export function ConfirmableLabel({
  label,
  confirmedLabel,
  confirmed,
}: {
  label: string;
  confirmedLabel: string;
  confirmed: boolean;
}) {
  if (!confirmed) return label;
  return (
    <>
      <CheckmarkIcon />
      {confirmedLabel}
    </>
  );
}

// Tells screen readers that an action worked, for a confirmation that is only visual.
export function ConfirmationStatus({ message }: { message: string | null }) {
  return (
    <span role="status" className="sr-only">
      {message ?? ''}
    </span>
  );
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

// The widest a form or its text grows on larger screens, so one wide screen doesn't stretch a
// line of text or a field across the whole window.
export const CONTENT_MAX_WIDTH = 'sm:max-w-xl';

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
      <ExclamationmarkTriangleIcon size={44} className="text-ink-tertiary" />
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

type SkeletonBarProps = {
  width: string;
  height: number;
  // Corner radius in px. A large value makes a pill.
  radius?: number;
};

export function SkeletonBar({ width, height, radius = 3 }: SkeletonBarProps) {
  return (
    <div
      aria-hidden="true"
      style={{ width, height, borderRadius: radius }}
      className="relative overflow-hidden bg-surface-subtle"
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
  // null while the title is still loading: a skeleton bar takes its place.
  title: string | null;
  backLabel: string;
  onBack: () => void;
  action?: ReactNode;
};

export function SubpageHeader({ title, backLabel, onBack, action }: SubpageHeaderProps) {
  return (
    <div className="grid min-h-11 grid-cols-[1fr_auto_1fr] items-center gap-2">
      <div className="flex justify-start">
        <Button variant="ghost" iconOnly aria-label={backLabel} onClick={onBack}>
          <ChevronBackwardIcon size={22} />
        </Button>
      </div>
      {title === null ? (
        <div className="flex h-[17px] items-center justify-center">
          <h2 className="sr-only">Loading</h2>
          <SkeletonBar width="6rem" height={13} />
        </div>
      ) : (
        <h2 className="min-w-0 truncate text-center text-[17px] leading-none font-semibold text-ink">
          {title}
        </h2>
      )}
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
