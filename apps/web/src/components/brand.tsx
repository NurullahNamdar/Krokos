import { cn } from './classes';

/**
 * Original line drawing of a saffron crocus: three petals, the red stigmas
 * the gatherers of Akrotiri picked. Uses currentColor so it follows the theme.
 */
export function CrocusMark({
  className,
  title,
}: {
  readonly className?: string;
  readonly title?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn('shrink-0', className)}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      fill="none"
    >
      {title ? <title>{title}</title> : null}
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M32 58V30" />
        <path d="M32 30c-8-4-11-12-9-20 6 2 9 8 9 14" />
        <path d="M32 30c8-4 11-12 9-20-6 2-9 8-9 14" />
        <path d="M32 24c0-6 1-11 0-16" />
        <path d="M32 46c-5-1-8-4-9-8M32 50c5-1 8-4 9-8" opacity="0.6" />
      </g>
      <g className="text-fresco" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M29 30l-4-6M35 30l4-6M32 29v-7" />
      </g>
    </svg>
  );
}

export function Wordmark({ className }: { readonly className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <CrocusMark className="text-saffron-ink size-7" />
      <span className="flex flex-col leading-none">
        <span className="font-display text-2xl tracking-[0.18em]">KROKOS</span>
        <span className="font-display text-muted mt-0.5 text-[0.7rem] italic tracking-[0.3em]">
          Κρόκος
        </span>
      </span>
    </span>
  );
}

/** A thin rule with a crocus in the middle: section divider. */
export function FrescoDivider({ className }: { readonly className?: string }) {
  return (
    <div className={cn('text-saffron-ink flex items-center gap-4', className)} aria-hidden="true">
      <span className="rule flex-1" />
      <CrocusMark className="size-6" />
      <span className="rule flex-1" />
    </div>
  );
}
