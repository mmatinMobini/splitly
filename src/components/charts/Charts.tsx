import { cn } from '../../lib/cn';

export interface DonutSegment {
  key: string;
  label: string;
  value: number;
  displayValue: string;
  color: string;
}

const DONUT_RADIUS = 42;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

/**
 * Accessible SVG donut chart. The ring itself is revealed as a single labelled
 * image and every segment is also listed in visible HTML text with its value
 * and share, so colour is never the only way to read the chart.
 */
export function DonutChart({
  segments,
  centerValue,
  centerLabel,
  ariaLabel,
  className,
}: {
  segments: DonutSegment[];
  centerValue: string;
  centerLabel: string;
  ariaLabel: string;
  className?: string;
}) {
  const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0);
  let offset = 0;

  return (
    <figure className={cn('flex flex-col items-center gap-5 sm:flex-row', className)}>
      <div
        role="img"
        aria-label={ariaLabel}
        className="relative h-40 w-40 shrink-0"
      >
        <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden="true">
          <g transform="rotate(-90 60 60)">
            <circle
              cx="60"
              cy="60"
              r={DONUT_RADIUS}
              fill="none"
              stroke="var(--surface-2)"
              strokeWidth="15"
            />
            {total > 0
              ? segments.map((segment) => {
                  const value = Math.max(0, segment.value);
                  const fraction = value / total;
                  const dash = fraction * DONUT_CIRCUMFERENCE;
                  const gap = Math.max(0, DONUT_CIRCUMFERENCE - dash);
                  const dashOffset = -offset * DONUT_CIRCUMFERENCE;
                  offset += fraction;
                  return (
                    <circle
                      key={segment.key}
                      cx="60"
                      cy="60"
                      r={DONUT_RADIUS}
                      fill="none"
                      stroke={segment.color}
                      strokeWidth="15"
                      strokeDasharray={`${dash} ${gap}`}
                      strokeDashoffset={dashOffset}
                      className="donut-anim"
                    />
                  );
                })
              : null}
          </g>
        </svg>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center"
        >
          <span className="text-[0.58rem] font-bold tracking-[0.12em] text-muted uppercase">
            {centerLabel}
          </span>
          <span className="tabular mt-0.5 text-base leading-tight font-bold text-ink">
            {centerValue}
          </span>
        </div>
      </div>

      <div className="grid w-full min-w-0 flex-1 gap-2">
        {segments.map((segment) => {
          const percentage =
            total > 0 ? Math.round((Math.max(0, segment.value) / total) * 100) : 0;
          return (
            <div key={segment.key} className="flex items-center gap-2.5 text-sm">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: segment.color }}
              />
              <span className="min-w-0 flex-1 truncate font-semibold text-ink">
                {segment.label}
              </span>
              <span className="tabular shrink-0 font-semibold text-ink">
                {segment.displayValue}
              </span>
              <span className="tabular w-9 shrink-0 text-right text-xs text-muted">
                {percentage}%
              </span>
            </div>
          );
        })}
      </div>
    </figure>
  );
}

export interface DivergingBarItem {
  key: string;
  label: string;
  sublabel?: string;
  value: number;
  displayValue: string;
  /**
   * Optional explicit bar length as a fraction (0–1) of the half-track. Use
   * when rows come from different currencies and must be scaled by a ratio
   * (e.g. share of that group's total) rather than by raw minor units.
   */
  barFraction?: number;
}

/**
 * Horizontal diverging bars around a zero axis (positive grows right, negative
 * grows left). Each row shows its name and formatted amount as text, so screen
 * readers and colour-blind users get the same information without the bars.
 * Rows are role=list/listitem (not ul/li) so they never collide with the
 * ledger's list-item selectors.
 */
export function DivergingBars({
  items,
  ariaLabel,
  zeroLeftLabel,
  zeroRightLabel,
  className,
}: {
  items: DivergingBarItem[];
  ariaLabel: string;
  zeroLeftLabel?: string;
  zeroRightLabel?: string;
  className?: string;
}) {
  const observedMax = Math.max(1, ...items.map((item) => Math.abs(item.value)));
  return (
    <div aria-label={ariaLabel} role="list" className={cn('space-y-3.5', className)}>
      {zeroLeftLabel || zeroRightLabel ? (
        <div
          aria-hidden="true"
          className="flex items-center justify-between text-[0.65rem] font-bold tracking-[0.1em] text-muted uppercase"
        >
          <span>{zeroLeftLabel}</span>
          <span>{zeroRightLabel}</span>
        </div>
      ) : null}
      {items.map((item, index) => {
        const fraction =
          item.barFraction !== undefined
            ? Math.min(1, Math.max(0, item.barFraction))
            : Math.abs(item.value) / observedMax;
        const widthPct = fraction * 50;
        const positive = item.value > 0;
        const negative = item.value < 0;
        return (
          <div key={item.key} role="listitem" className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="min-w-0 truncate text-sm font-semibold text-ink">
                {item.label}
                {item.sublabel ? (
                  <span className="ml-1.5 text-[0.7rem] font-medium text-muted">
                    · {item.sublabel}
                  </span>
                ) : null}
              </p>
              <span
                className={cn(
                  'tabular shrink-0 text-sm font-bold',
                  positive
                    ? 'text-positive'
                    : negative
                      ? 'text-negative'
                      : 'text-muted',
                )}
              >
                {item.displayValue}
              </span>
            </div>
            <div
              aria-hidden="true"
              className="relative h-2.5 overflow-hidden rounded-full bg-surface-2"
            >
              <span className="absolute inset-y-0 left-1/2 w-px bg-line" />
              {positive ? (
                <span
                  className="bar-anim absolute inset-y-0 left-1/2 rounded-r-full"
                  style={{
                    width: `${widthPct}%`,
                    background:
                      'linear-gradient(90deg, color-mix(in srgb, var(--positive) 72%, white), var(--positive))',
                    animationDelay: `${index * 60}ms`,
                  }}
                />
              ) : null}
              {negative ? (
                <span
                  className="bar-anim absolute inset-y-0 right-1/2 rounded-l-full"
                  style={{
                    width: `${widthPct}%`,
                    background:
                      'linear-gradient(90deg, var(--negative), color-mix(in srgb, var(--negative) 72%, white))',
                    transformOrigin: 'right center',
                    animationDelay: `${index * 60}ms`,
                  }}
                />
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export interface PaidShareItem {
  key: string;
  label: string;
  paid: number;
  share: number;
  paidLabel: string;
  shareLabel: string;
}

/** Paired horizontal bars comparing what each member paid with what they owe. */
export function PaidVsShareChart({
  items,
  paidText = 'Paid',
  shareText = 'Share',
  ariaLabel,
  className,
}: {
  items: PaidShareItem[];
  paidText?: string;
  shareText?: string;
  ariaLabel: string;
  className?: string;
}) {
  const observedMax = Math.max(
    1,
    ...items.flatMap((item) => [Math.abs(item.paid), Math.abs(item.share)]),
  );

  return (
    <div className={className}>
      <div
        aria-hidden="true"
        className="flex flex-wrap items-center gap-4 text-xs font-semibold text-muted"
      >
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: 'linear-gradient(135deg, var(--accent), var(--violet))' }}
          />
          {paidText}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="bg-sky-gradient h-2.5 w-2.5 rounded-full" />
          {shareText}
        </span>
      </div>

      <div aria-label={ariaLabel} role="list" className="mt-3.5 space-y-3.5">
        {items.map((item, index) => (
          <div key={item.key} role="listitem">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="min-w-0 truncate text-sm font-semibold text-ink">
                {item.label}
              </span>
              <span className="tabular shrink-0 text-xs text-muted">
                {item.paidLabel} {paidText.toLowerCase()} · {item.shareLabel}{' '}
                {shareText.toLowerCase()}
              </span>
            </div>
            <div aria-hidden="true" className="mt-1.5 space-y-1">
              <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                <div
                  className="bar-anim h-full rounded-full"
                  style={{
                    width: `${(Math.max(0, item.paid) / observedMax) * 100}%`,
                    background: 'linear-gradient(90deg, var(--accent), var(--violet))',
                    animationDelay: `${index * 70}ms`,
                  }}
                />
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                <div
                  className="bg-sky-gradient bar-anim h-full rounded-full"
                  style={{
                    width: `${(Math.max(0, item.share) / observedMax) * 100}%`,
                    animationDelay: `${index * 70 + 40}ms`,
                  }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
