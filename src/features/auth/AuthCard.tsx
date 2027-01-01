import type { ReactNode } from 'react';
import { CheckCircle2 } from 'lucide-react';

export function AuthHeading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow?: string;
  title: string;
  subtitle: ReactNode;
}) {
  return (
    <div className="mb-7">
      {eyebrow ? (
        <p className="inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent-soft px-3 py-1 text-[0.68rem] font-bold tracking-[0.14em] text-accent uppercase">
          <span aria-hidden="true" className="bg-accent-gradient h-1.5 w-1.5 rounded-full" />
          {eyebrow}
        </p>
      ) : null}
      <h1 className="mt-3 font-display text-[2.5rem] leading-[1.02] tracking-[-0.02em] text-ink">
        {title}
      </h1>
      <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">{subtitle}</p>
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-2xl border border-negative/20 bg-negative-soft px-4 py-3 text-sm font-medium leading-relaxed text-negative"
    >
      {message}
    </div>
  );
}

export function AuthSuccess({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="animate-rise rounded-3xl border border-line bg-surface/90 p-6 shadow-card backdrop-blur-xl">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-positive-soft text-positive">
        <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="mt-4 font-display text-[1.9rem] leading-tight text-ink">{title}</h2>
      <div className="mt-2 space-y-3 text-sm leading-relaxed text-muted">{children}</div>
    </div>
  );
}
