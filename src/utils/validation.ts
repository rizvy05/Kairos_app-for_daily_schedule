import { normalizeHex } from '@/theme/tokens';

export function requireText(value: string, label: string, maxLength = 120): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`${label} is required.`);
  if (trimmed.length > maxLength) throw new Error(`${label} must be ${maxLength} characters or fewer.`);
  return trimmed;
}

export function cleanText(value: string | null | undefined, maxLength = 2000): string {
  return (value ?? '').trim().slice(0, maxLength);
}

export function optionalText(value: string | null | undefined, maxLength = 2000): string | null {
  const cleaned = cleanText(value, maxLength);
  return cleaned.length > 0 ? cleaned : null;
}

export function safeColor(value: string | null | undefined, fallback: string): string {
  return normalizeHex(value ?? '') ?? fallback;
}

export function requirePositiveInt(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label} must be greater than zero.`);
  return Math.round(value);
}

export function requireNonNegative(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0) throw new Error(`${label} cannot be negative.`);
  return value;
}

export function requireFinite(value: number, label: string): number {
  if (!Number.isFinite(value)) throw new Error(`${label} must be a valid number.`);
  return value;
}

export function isValidTimeString(value: string | null | undefined): value is string {
  return !!value && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** Coerces SQLite 0/1 into a boolean. */
export function toBool(value: unknown): boolean {
  return value === 1 || value === true || value === '1';
}
