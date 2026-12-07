import {
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { Link, type LinkProps } from 'react-router';

import { buttonClasses, cn, type Size, type Variant } from './classes';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: Variant;
  readonly size?: Size;
  readonly busy?: boolean;
}

export function Button({
  variant,
  size,
  busy = false,
  className,
  children,
  disabled,
  type,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type ?? 'button'}
      className={buttonClasses(variant, size, className)}
      disabled={disabled === true || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy ? <Spinner /> : null}
      {children}
    </button>
  );
}

interface ButtonLinkProps extends LinkProps {
  readonly variant?: Variant;
  readonly size?: Size;
}

export function ButtonLink({ variant, size, className, ...rest }: ButtonLinkProps) {
  return (
    <Link
      className={buttonClasses(
        variant,
        size,
        typeof className === 'string' ? className : undefined,
      )}
      {...rest}
    />
  );
}

/* ------------------------------------------------------------ feedback */

export function Spinner({ className }: { readonly className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent',
        className,
      )}
    />
  );
}

export function LoadingBlock({ label }: { readonly label: string }) {
  return (
    <div role="status" className="text-muted flex items-center gap-3 py-12">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

type Tone = 'info' | 'success' | 'error' | 'warning';

const TONES: Record<Tone, string> = {
  info: 'border-aegean/40 bg-aegean/8 text-ink',
  success: 'border-success/40 bg-success/10 text-ink',
  error: 'border-danger/50 bg-danger/8 text-ink',
  warning: 'border-saffron/60 bg-saffron/12 text-ink',
};

export function Alert({
  tone = 'info',
  children,
  action,
  className,
}: {
  readonly tone?: Tone;
  readonly children: ReactNode;
  readonly action?: ReactNode;
  readonly className?: string;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm',
        TONES[tone],
        className,
      )}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  readonly children: ReactNode;
  readonly tone?: 'neutral' | 'saffron' | 'fresco' | 'aegean';
}) {
  const tones = {
    neutral: 'border-line text-muted',
    saffron: 'border-saffron/60 text-saffron-ink',
    fresco: 'border-fresco/60 text-fresco',
    aegean: 'border-aegean/50 text-aegean',
  } as const;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[0.7rem] font-semibold uppercase tracking-wide',
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  lead,
  children,
}: {
  readonly eyebrow?: string;
  readonly title: string;
  readonly lead?: string;
  readonly children?: ReactNode;
}) {
  return (
    <header className="container-page pb-8 pt-12 sm:pt-16">
      {eyebrow ? <p className="eyebrow mb-3">{eyebrow}</p> : null}
      <h1 className="text-4xl leading-tight sm:text-5xl">{title}</h1>
      {lead ? (
        <p className="text-muted mt-4 max-w-2xl text-base leading-relaxed sm:text-lg">{lead}</p>
      ) : null}
      {children}
    </header>
  );
}

/* --------------------------------------------------------------- fields */

interface FieldShellProps {
  readonly label: ReactNode;
  readonly error?: string | undefined;
  readonly hint?: string | undefined;
  readonly optionalLabel?: string | undefined;
  readonly className?: string | undefined;
  readonly children: (ids: { id: string; describedBy: string | undefined }) => ReactNode;
}

function FieldShell({ label, error, hint, optionalLabel, className, children }: FieldShellProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-ink text-sm font-medium">
        {label}
        {optionalLabel ? (
          <span className="text-muted ml-1 font-normal">({optionalLabel})</span>
        ) : null}
      </label>
      {children({ id, describedBy })}
      {hint && !error ? (
        <p id={hintId} className="text-muted text-xs">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-danger text-xs font-medium">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const CONTROL =
  'w-full min-w-0 rounded-lg border bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-muted/70 transition focus:border-ink focus:outline-none sm:text-sm';

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly label: ReactNode;
  readonly error?: string | undefined;
  readonly hint?: string | undefined;
  readonly optionalLabel?: string | undefined;
  readonly fieldClassName?: string;
}

export function TextField({
  label,
  error,
  hint,
  optionalLabel,
  fieldClassName,
  className,
  ...rest
}: TextFieldProps) {
  return (
    <FieldShell
      label={label}
      error={error}
      hint={hint}
      optionalLabel={optionalLabel}
      className={fieldClassName}
    >
      {({ id, describedBy }) => (
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(CONTROL, error ? 'border-danger' : 'border-line', className)}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  readonly label: ReactNode;
  readonly error?: string | undefined;
  readonly hint?: string | undefined;
  readonly optionalLabel?: string | undefined;
  readonly fieldClassName?: string;
}

export function TextArea({
  label,
  error,
  hint,
  optionalLabel,
  fieldClassName,
  className,
  ...rest
}: TextAreaProps) {
  return (
    <FieldShell
      label={label}
      error={error}
      hint={hint}
      optionalLabel={optionalLabel}
      className={fieldClassName}
    >
      {({ id, describedBy }) => (
        <textarea
          id={id}
          rows={3}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(CONTROL, 'resize-y', error ? 'border-danger' : 'border-line', className)}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  readonly label: ReactNode;
  readonly error?: string | undefined;
  readonly fieldClassName?: string;
}

export function SelectField({
  label,
  error,
  fieldClassName,
  className,
  children,
  ...rest
}: SelectFieldProps) {
  return (
    <FieldShell label={label} error={error} className={fieldClassName}>
      {({ id, describedBy }) => (
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            CONTROL,
            'appearance-auto',
            error ? 'border-danger' : 'border-line',
            className,
          )}
          {...rest}
        >
          {children}
        </select>
      )}
    </FieldShell>
  );
}

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  readonly label: ReactNode;
  readonly error?: string | undefined;
}

export function Checkbox({ label, error, className, ...rest }: CheckboxProps) {
  const id = useId();
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          className="size-4.5 accent-saffron mt-0.5 shrink-0"
          {...rest}
        />
        <label htmlFor={id} className="text-ink text-sm leading-snug">
          {label}
        </label>
      </div>
      {error ? <p className="pl-7.5 text-danger text-xs font-medium">{error}</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------ quantity */

export function QuantityStepper({
  value,
  onChange,
  decreaseLabel,
  increaseLabel,
  max,
}: {
  readonly value: number;
  readonly onChange: (next: number) => void;
  readonly decreaseLabel: string;
  readonly increaseLabel: string;
  readonly max: number;
}) {
  const step =
    'grid size-9 place-items-center rounded-full text-lg leading-none transition hover:bg-raised disabled:opacity-40';
  return (
    <div className="border-line bg-surface inline-flex items-center rounded-full border">
      <button
        type="button"
        className={step}
        aria-label={decreaseLabel}
        onClick={() => onChange(value - 1)}
      >
        −
      </button>
      <span className="min-w-7 text-center text-sm font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className={step}
        aria-label={increaseLabel}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}

/* ------------------------------------------------------------- tabs/seg */

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  readonly value: T;
  readonly options: readonly { value: T; label: string }[];
  readonly onChange: (value: T) => void;
  readonly label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="border-line bg-surface inline-flex max-w-full flex-wrap gap-1 rounded-full border p-1"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            'rounded-full px-4 py-1.5 text-sm font-medium transition',
            option.value === value ? 'bg-ink text-canvas' : 'text-muted hover:text-ink',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
