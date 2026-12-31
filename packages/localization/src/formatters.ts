import type { SupportedLocale } from '@minimyths/contracts';

const LOCALE_MAP: Record<SupportedLocale, string> = {
  en: 'en-US',
  es: 'es-ES',
  ta: 'ta-IN',
  hi: 'hi-IN',
  ar: 'ar-SA',
};

export function isRtlLocale(locale: string): boolean {
  return locale === 'ar' || locale.startsWith('ar-');
}

export function resolveIntlLocale(locale: string): string {
  return LOCALE_MAP[locale as SupportedLocale] ?? locale ?? 'en-US';
}

export function formatLocalizedNumber(value: number, locale: string, compact = false): string {
  return new Intl.NumberFormat(resolveIntlLocale(locale), compact ? { notation: 'compact' } : undefined).format(value);
}

export function formatLocalizedDateRange(startsAt: string, endsAt: string, locale: string): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const fmt = new Intl.DateTimeFormat(resolveIntlLocale(locale), {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}

export function formatLocalizedDate(isoDate: string, locale: string): string {
  return new Intl.DateTimeFormat(resolveIntlLocale(locale), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(isoDate));
}

export function formatRelativeTime(isoDate: string, locale: string, nowMs = Date.now()): string {
  const diffSec = Math.round((new Date(isoDate).getTime() - nowMs) / 1000);
  const rtf = new Intl.RelativeTimeFormat(resolveIntlLocale(locale), { numeric: 'auto' });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(diffSec, 'second');
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
  return rtf.format(Math.round(diffSec / 86400), 'day');
}

export function formatCountdownDuration(secondsRemaining: number): string {
  const clamped = Math.max(0, Math.floor(secondsRemaining));
  const days = Math.floor(clamped / 86400);
  const hours = Math.floor((clamped % 86400) / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;

  if (days > 0) {
    return `${days}d ${String(hours).padStart(2, '0')}h`;
  }
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}
