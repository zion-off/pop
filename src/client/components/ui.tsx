import { useId, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { CaretLeftIcon, EyeIcon, EyeSlashIcon, WarningIcon } from '@phosphor-icons/react';
import { SpringPillTrack, type PillOption } from './SpringPillTrack.tsx';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';
type ButtonSize = 'sm' | 'base' | 'lg';

const BUTTON_VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent active:opacity-80',
  secondary: 'bg-surface-subtle text-ink active:opacity-70',
  ghost: 'bg-transparent text-accent active:opacity-60',
  destructive: 'bg-danger text-on-accent active:opacity-80',
};

const BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-10 px-3 text-[14px] gap-1.5',
  base: 'min-h-11 px-3.5 text-[15px] gap-1.5',
  lg: 'min-h-11 px-3.5 text-[17px] leading-none gap-1.5',
};

const ICON_BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'size-10',
  base: 'size-11',
  lg: 'size-11',
};

type ButtonProps = Omit<ComponentPropsWithoutRef<'button'>, 'className'> & {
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
  const sizeClass = iconOnly ? ICON_BUTTON_SIZE_CLASSES[size] : BUTTON_SIZE_CLASSES[size];
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex shrink-0 items-center justify-center rounded-lg font-medium whitespace-nowrap disabled:opacity-40 ${BUTTON_VARIANT_CLASSES[variant]} ${sizeClass} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

type FieldInputProps = Omit<ComponentPropsWithoutRef<'input'>, 'onChange' | 'className'> & {
  label?: string;
  error?: string;
  onValueChange: (value: string) => void;
  className?: string;
};

export function FieldInput({
  label,
  error,
  onValueChange,
  id,
  className = '',
  ...rest
}: FieldInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className="grid gap-1.5">
      {label !== undefined && (
        <label htmlFor={inputId} className="text-[13px] text-ink-secondary">
          {label}
        </label>
      )}
      <div
        className={`-mx-4 border-y px-4 ${error !== undefined ? 'border-danger' : 'border-hairline'}`}
      >
        <input
          id={inputId}
          onChange={(event) => onValueChange(event.target.value)}
          className={`w-full bg-transparent py-3 text-[16px] text-ink caret-accent outline-none placeholder:text-ink-tertiary ${className}`}
          {...rest}
        />
      </div>
      {error !== undefined && <p className="text-[13px] text-danger">{error}</p>}
    </div>
  );
}

type SecretInputProps = Omit<FieldInputProps, 'type'>;

export function SecretInput({ label, error, onValueChange, id, ...rest }: SecretInputProps) {
  const [visible, setVisible] = useState(false);
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className="grid gap-1.5">
      {label !== undefined && (
        <label htmlFor={inputId} className="text-[13px] text-ink-secondary">
          {label}
        </label>
      )}
      <div
        className={`-mx-4 flex items-center border-y px-4 ${error !== undefined ? 'border-danger' : 'border-hairline'}`}
      >
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          onChange={(event) => onValueChange(event.target.value)}
          className="w-full bg-transparent py-3 pr-2 text-[16px] text-ink caret-accent outline-none placeholder:text-ink-tertiary"
          {...rest}
        />
        <button
          type="button"
          aria-label={visible ? 'Hide value' : 'Show value'}
          onClick={() => setVisible((prev) => !prev)}
          className="-mr-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-secondary active:opacity-60"
        >
          {visible ? <EyeSlashIcon size={18} /> : <EyeIcon size={18} />}
        </button>
      </div>
      {error !== undefined && <p className="text-[13px] text-danger">{error}</p>}
    </div>
  );
}

export type SegmentOption<T extends string> = PillOption<T>;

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
    <SpringPillTrack
      options={options}
      value={value}
      onChange={onChange}
      variant="segmented"
      size={size}
      ariaLabel={ariaLabel}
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

// Errors from an action show as an iOS alert. It reappears for each new failure.
export function ErrorBanner({ message }: { message: string | null }) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (message === null) {
    if (dismissed !== null) setDismissed(null);
    return null;
  }
  if (dismissed === message) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-10">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label="Error"
        className="ios-alert squircle w-[270px] overflow-hidden bg-surface-elevated text-center"
        style={{ borderRadius: 14 }}
      >
        <div className="grid gap-1 px-4 pt-5 pb-4">
          <p className="text-[17px] leading-snug font-semibold text-ink">Something Went Wrong</p>
          <p className="text-[13px] leading-snug break-words text-ink">{message}</p>
        </div>
        <button
          type="button"
          autoFocus
          onClick={() => setDismissed(message)}
          className="min-h-11 w-full border-t border-hairline text-[17px] font-semibold text-accent active:bg-tint"
        >
          OK
        </button>
      </div>
    </div>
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
      <button
        type="button"
        onClick={onRetry}
        className="min-h-11 px-3 text-[17px] text-accent active:opacity-60"
      >
        Try Again
      </button>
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
        <Button variant="ghost" iconOnly aria-label={backLabel} onClick={onBack} className="-ml-3">
          <CaretLeftIcon size={22} />
        </Button>
      </div>
      <h2 className="min-w-0 truncate text-center text-[17px] leading-none font-semibold text-ink">
        {title}
      </h2>
      <div className="-mr-3.5 flex justify-end">{action}</div>
    </div>
  );
}

type InlineConfirmProps = {
  message: string;
  confirmLabel: string;
  pending: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

export function InlineConfirm({
  message,
  confirmLabel,
  pending,
  error = null,
  onConfirm,
  onCancel,
}: InlineConfirmProps) {
  return (
    <div className="-mx-4 grid gap-3 border-y border-hairline px-4 py-3.5">
      <p className="text-[14px] text-ink-secondary">{message}</p>
      <ErrorBanner message={error} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="sm" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="destructive" size="sm" loading={pending} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </div>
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
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="-mx-4 min-h-11 px-4 py-3 text-center text-[15px] font-medium text-danger active:bg-tint disabled:opacity-40"
    >
      {label}
    </button>
  );
}

type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label: string;
};

export function Switch({ checked, onChange, disabled = false, label }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-40 ${checked ? 'bg-success' : 'bg-ink-secondary/30'}`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-0.5 left-0.5 size-[27px] rounded-full bg-white shadow-sm transition-transform duration-200 ${checked ? 'translate-x-5' : ''}`}
      />
    </button>
  );
}
