import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '../../lib/cn';

const CONTROL =
  'w-full rounded-2xl border border-line bg-surface px-3.5 text-[0.95rem] text-ink placeholder:text-muted/70 transition-colors focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus disabled:opacity-60 aria-[invalid=true]:border-negative';

interface FieldShellProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  className?: string;
  children: ReactNode;
  errorId?: string;
  hintId?: string;
}

function FieldShell({
  id,
  label,
  hint,
  error,
  optional,
  className,
  children,
  errorId,
  hintId,
}: FieldShellProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label
        htmlFor={id}
        className="flex items-baseline justify-between gap-2 text-sm font-semibold text-ink"
      >
        <span>{label}</span>
        {optional ? (
          <span className="text-xs font-medium text-muted">Optional</span>
        ) : null}
      </label>
      {children}
      {hint && !error ? (
        <p id={hintId} className="text-xs leading-relaxed text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-xs font-medium leading-relaxed text-negative">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  containerClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    hint,
    error,
    optional,
    leading,
    trailing,
    className,
    containerClassName,
    id,
    ...rest
  },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  return (
    <FieldShell
      id={inputId}
      label={label}
      hint={hint}
      error={error}
      optional={optional}
      className={containerClassName}
      errorId={errorId}
      hintId={hintId}
    >
      <div className="relative">
        {leading ? (
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-muted">
            {leading}
          </span>
        ) : null}
        <input
          {...rest}
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={cn(
            CONTROL,
            'h-11',
            Boolean(leading) && 'pl-10',
            Boolean(trailing) && 'pr-11',
            className,
          )}
        />
        {trailing ? (
          <span className="absolute inset-y-0 right-2 flex items-center">{trailing}</span>
        ) : null}
      </div>
    </FieldShell>
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  containerClassName?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, optional, className, containerClassName, id, children, ...rest },
  ref,
) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const errorId = `${selectId}-error`;
  const hintId = `${selectId}-hint`;
  return (
    <FieldShell
      id={selectId}
      label={label}
      hint={hint}
      error={error}
      optional={optional}
      className={containerClassName}
      errorId={errorId}
      hintId={hintId}
    >
      <select
        {...rest}
        ref={ref}
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        className={cn(
          CONTROL,
          'h-11 appearance-none bg-[length:16px_16px] bg-[right_0.9rem_center] bg-no-repeat pr-9',
          className,
        )}
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236b756e' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
        }}
      >
        {children}
      </select>
    </FieldShell>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  containerClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    { label, hint, error, optional, className, containerClassName, id, ...rest },
    ref,
  ) {
    const autoId = useId();
    const areaId = id ?? autoId;
    const errorId = `${areaId}-error`;
    const hintId = `${areaId}-hint`;
    return (
      <FieldShell
        id={areaId}
        label={label}
        hint={hint}
        error={error}
        optional={optional}
        className={containerClassName}
        errorId={errorId}
        hintId={hintId}
      >
        <textarea
          {...rest}
          ref={ref}
          id={areaId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={cn(CONTROL, 'min-h-24 py-3 leading-relaxed', className)}
        />
      </FieldShell>
    );
  },
);
