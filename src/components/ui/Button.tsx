import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';
import { cn } from '../../lib/cn';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'subtle'
  | 'danger';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-accent-gradient text-accent-ink shadow-glow hover:brightness-110 active:scale-[0.98] active:brightness-95',
  secondary:
    'border border-line bg-surface text-ink hover:border-accent/35 hover:bg-surface-2 active:bg-surface-2',
  ghost: 'text-ink hover:bg-surface-2 active:bg-surface-2',
  subtle: 'bg-surface-2 text-ink hover:brightness-[0.97] dark:hover:brightness-110',
  danger:
    'bg-negative text-white hover:brightness-110 active:scale-[0.98] active:brightness-95 dark:text-[#1d0b07]',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5 rounded-xl',
  md: 'h-11 px-4 text-sm gap-2 rounded-2xl',
  lg: 'h-12 px-5 text-[0.95rem] gap-2 rounded-2xl',
  icon: 'h-10 w-10 rounded-xl justify-center',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children?: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center font-semibold tracking-[-0.01em] transition-[filter,background-color,border-color,transform,opacity] duration-150 select-none disabled:scale-100 disabled:opacity-55 disabled:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
    >
      {loading ? (
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : null}
      {children}
    </button>
  );
}
