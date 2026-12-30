import { cn } from '../lib/cn';

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn('h-9 w-9 shrink-0', className)}
    >
      <rect width="32" height="32" rx="10" fill="var(--accent)" />
      <circle cx="16" cy="10.4" r="2.1" fill="var(--accent-ink)" />
      <rect x="7.5" y="14.7" width="17" height="2.6" rx="1.3" fill="var(--accent-ink)" />
      <circle cx="16" cy="21.6" r="2.1" fill="var(--accent-ink)" />
    </svg>
  );
}

export function Brand({
  className,
  markClassName,
  wordmarkClassName,
}: {
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <BrandMark className={markClassName} />
      <span
        className={cn(
          'font-display text-[1.75rem] leading-none tracking-[-0.02em] text-ink',
          wordmarkClassName,
        )}
      >
        Splitly
      </span>
    </span>
  );
}
