import { ContentLanguage } from '../types';

const GUJARATI_DIGITS = ['૦', '૧', '૨', '૩', '૪', '૫', '૬', '૭', '૮', '૯'];

/**
 * Converts ASCII digits (0-9) in a string or number to Gujarati Unicode digits (૦-૯).
 * Leaves all other characters (letters, commas, decimal points, currency symbols, hyphens) untouched.
 */
export function toGujaratiDigits(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[0-9]/g, (d) => GUJARATI_DIGITS[Number(d)]);
}

/**
 * Converts digits to Gujarati only when lang === 'gu'.
 */
export function formatPdfDigits(
  value: string | number | null | undefined,
  lang: ContentLanguage
): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  return lang === 'gu' ? toGujaratiDigits(str) : str;
}

/**
 * Formats a number using Indian digit grouping (en-IN), converting digits to Gujarati when lang === 'gu'.
 */
export function formatPdfNumber(
  num: number,
  lang: ContentLanguage,
  options?: Intl.NumberFormatOptions
): string {
  const safe = Number.isFinite(num) ? num : 0;
  const formatted = safe.toLocaleString('en-IN', options);
  return lang === 'gu' ? toGujaratiDigits(formatted) : formatted;
}

/**
 * Formats currency with ₹ symbol (e.g. ₹12,500.00 or ₹૧૨,૫૦૦.૦૦ in Gujarati).
 * Preserves negative sign before the rupee symbol.
 */
export function formatPdfMoney(
  amount: number,
  lang: ContentLanguage,
  decimals = 2
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const localized = lang === 'gu' ? toGujaratiDigits(formatted) : formatted;
  return safe < 0 ? `-₹${localized}` : `₹${localized}`;
}
