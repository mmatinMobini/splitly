import type { Currency } from '../models';

export interface CurrencyMeta {
  code: Currency;
  label: string;
  name: string;
  minorDigits: number;
  symbol: string | null;
  description: string;
}

export const CURRENCY_META: Record<Currency, CurrencyMeta> = {
  TOMAN: {
    code: 'TOMAN',
    label: 'Toman',
    name: 'Iranian Toman',
    minorDigits: 0,
    symbol: null,
    description: 'Whole Toman, no decimals',
  },
  USD: {
    code: 'USD',
    label: 'US Dollar',
    name: 'US Dollar',
    minorDigits: 2,
    symbol: '$',
    description: 'Dollars and cents',
  },
  EUR: {
    code: 'EUR',
    label: 'Euro',
    name: 'Euro',
    minorDigits: 2,
    symbol: '€',
    description: 'Euros and cents',
  },
};

/**
 * Product-level cap per monetary value. Chosen so that realistic group totals
 * stay far inside JavaScript's safe-integer range while remaining generous.
 * The same value is mirrored in the SQL CHECK constraints.
 */
export const MAX_MINOR_AMOUNT = 10_000_000_000;

export type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function isMinorAmount(value: number): boolean {
  return Number.isSafeInteger(value);
}

export function parseAmountToMinor(
  raw: string,
  currency: Currency,
): ParseResult<number> {
  const cleaned = raw.trim().replace(/[,\s_]/g, '');
  if (cleaned.length === 0) {
    return { ok: false, error: 'Enter an amount.' };
  }

  const meta = CURRENCY_META[currency];

  if (meta.minorDigits === 0) {
    if (cleaned.includes('.')) {
      return { ok: false, error: 'Toman amounts cannot include decimals.' };
    }
    if (!/^\d+$/.test(cleaned)) {
      return { ok: false, error: 'Enter a valid whole Toman amount.' };
    }
    const value = Number(cleaned);
    if (!Number.isSafeInteger(value)) {
      return { ok: false, error: 'Amount is too large.' };
    }
    if (value <= 0) {
      return { ok: false, error: 'Amount must be greater than zero.' };
    }
    if (value > MAX_MINOR_AMOUNT) {
      return {
        ok: false,
        error: `Amount cannot exceed ${formatMoney(MAX_MINOR_AMOUNT, currency)}.`,
      };
    }
    return { ok: true, value };
  }

  if (!/^\d+(\.\d*)?$/.test(cleaned)) {
    return { ok: false, error: 'Enter a valid amount.' };
  }

  const [wholeRaw, fractionRaw = ''] = cleaned.split('.');
  if (fractionRaw.length > meta.minorDigits) {
    return {
      ok: false,
      error: `Use at most ${meta.minorDigits} decimal places.`,
    };
  }

  const whole = Number(wholeRaw);
  if (!Number.isSafeInteger(whole)) {
    return { ok: false, error: 'Amount is too large.' };
  }

  const factor = 10 ** meta.minorDigits;
  const fraction = fractionRaw.padEnd(meta.minorDigits, '0');
  const value = whole * factor + (fraction.length > 0 ? Number(fraction) : 0);

  if (!Number.isSafeInteger(value)) {
    return { ok: false, error: 'Amount is too large.' };
  }
  if (value <= 0) {
    return { ok: false, error: 'Amount must be greater than zero.' };
  }
  if (value > MAX_MINOR_AMOUNT) {
    return {
      ok: false,
      error: `Amount cannot exceed ${formatMoney(MAX_MINOR_AMOUNT, currency)}.`,
    };
  }

  return { ok: true, value };
}

/**
 * Percentages are integer basis points: 100.00% = 10,000 bps, 33.33% = 3,333 bps.
 */
export function parsePercentageToBps(raw: string): ParseResult<number> {
  const cleaned = raw.trim().replace(/\s/g, '');
  if (cleaned.length === 0) {
    return { ok: false, error: 'Enter a percentage.' };
  }
  if (!/^\d+(\.\d*)?$/.test(cleaned)) {
    return { ok: false, error: 'Enter a valid percentage.' };
  }

  const [wholeRaw, fractionRaw = ''] = cleaned.split('.');
  if (fractionRaw.length > 2) {
    return { ok: false, error: 'Use at most 2 decimal places.' };
  }

  const whole = Number(wholeRaw);
  if (!Number.isSafeInteger(whole) || whole > 100) {
    return { ok: false, error: 'Percentage cannot exceed 100%.' };
  }

  const fraction = fractionRaw.padEnd(2, '0');
  const bps = whole * 100 + (fraction.length > 0 ? Number(fraction) : 0);

  if (bps <= 0) {
    return { ok: false, error: 'Percentage must be greater than zero.' };
  }
  if (bps > 10_000) {
    return { ok: false, error: 'Percentage cannot exceed 100%.' };
  }

  return { ok: true, value: bps };
}

export interface FormatMoneyOptions {
  plus?: boolean;
  showCode?: boolean;
}

export interface MoneyParts {
  sign: string;
  prefix: string;
  number: string;
  suffix: string;
  text: string;
}

export function formatMoneyParts(
  minor: number,
  currency: Currency,
  options: FormatMoneyOptions = {},
): MoneyParts {
  const meta = CURRENCY_META[currency];
  const safeMinor = Number.isSafeInteger(minor) ? minor : 0;
  const negative = safeMinor < 0;
  const sign = negative ? '-' : options.plus && safeMinor > 0 ? '+' : '';
  const majorUnits = Math.abs(safeMinor) / 10 ** meta.minorDigits;
  const number = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: meta.minorDigits,
    maximumFractionDigits: meta.minorDigits,
  }).format(majorUnits);

  const prefix = meta.symbol ?? '';
  const suffix = meta.symbol
    ? options.showCode
      ? ` ${meta.code}`
      : ''
    : options.showCode
      ? ' TOMAN'
      : ' Toman';

  const text = `${sign}${prefix}${number}${suffix}`;
  return { sign, prefix, number, suffix, text };
}

export function formatMoney(
  minor: number,
  currency: Currency,
  options: FormatMoneyOptions = {},
): string {
  return formatMoneyParts(minor, currency, options).text;
}

/** Plain, ungrouped amount suitable for prefilling a form input. */
export function formatAmountForInput(minor: number, currency: Currency): string {
  const meta = CURRENCY_META[currency];
  const abs = Math.abs(Math.trunc(minor));
  if (meta.minorDigits === 0) {
    return String(abs);
  }
  const factor = 10 ** meta.minorDigits;
  const whole = Math.floor(abs / factor);
  const fraction = String(abs % factor).padStart(meta.minorDigits, '0');
  return `${whole}.${fraction}`;
}

export function formatPercentageBps(bps: number): string {
  const whole = Math.floor(bps / 100);
  const fraction = bps % 100;
  if (fraction === 0) {
    return `${whole}%`;
  }
  return `${whole}.${String(fraction).padStart(2, '0').replace(/0+$/, '')}%`;
}

export function formatBpsForInput(bps: number): string {
  const whole = Math.floor(bps / 100);
  const fraction = bps % 100;
  if (fraction === 0) {
    return String(whole);
  }
  return `${whole}.${String(fraction).padStart(2, '0')}`;
}

export function splitMinorByBps(
  amountMinor: number,
  bps: number,
): { floor: number; remainder: number } {
  const product = amountMinor * bps;
  return {
    floor: Math.floor(product / 10_000),
    remainder: product % 10_000,
  };
}
