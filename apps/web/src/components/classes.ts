/** Class-name helpers shared by components (kept out of .tsx files for Fast Refresh). */

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

/* --------------------------------------------------------------- buttons */

export type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-saffron text-on-saffron hover:brightness-105 active:brightness-95 shadow-[0_1px_0_rgb(0_0_0/0.08)]',
  secondary: 'border border-ink/80 text-ink hover:bg-ink hover:text-canvas',
  ghost: 'text-ink hover:bg-raised',
  danger: 'border border-danger text-danger hover:bg-danger hover:text-canvas',
};

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-13 px-7 text-base',
};

export function buttonClasses(
  variant: Variant = 'primary',
  size: Size = 'md',
  extra?: string,
): string {
  return cn(
    'inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold tracking-wide transition',
    'disabled:cursor-not-allowed disabled:opacity-50',
    VARIANTS[variant],
    SIZES[size],
    extra,
  );
}
