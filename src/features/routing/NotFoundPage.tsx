import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { useDocumentTitle } from '../../app/hooks';

export function NotFoundPage() {
  useDocumentTitle('Page not found');

  return (
    <div className="mx-auto flex min-h-[55dvh] max-w-lg flex-col items-center justify-center text-center animate-rise">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <Compass className="h-6 w-6" aria-hidden="true" />
      </div>
      <p className="mt-5 text-[0.7rem] font-bold tracking-[0.14em] text-accent uppercase">
        Error 404
      </p>
      <h1 className="mt-2 font-display text-[2.6rem] leading-[1.02] tracking-[-0.02em] text-ink">
        This page went out for dinner
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        The address may be mistyped, or the page may have moved. Your groups and balances
        are safe — head back and pick up where you left off.
      </p>
      <Link
        to="/groups"
        className="mt-6 inline-flex h-11 items-center justify-center rounded-2xl bg-accent px-5 text-sm font-bold text-accent-ink shadow-card transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        Back to your groups
      </Link>
    </div>
  );
}
