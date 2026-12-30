import i18n from 'i18next';
import { I18nextProvider, initReactI18next, useTranslation } from 'react-i18next';
import en from './locales/en.json' with { type: 'json' };
import { isRtlLocale } from './formatters.js';

export const SUPPORTED_LOCALES = ['en', 'es', 'ta', 'hi', 'ar'] as const;

const LOADERS: Record<string, () => Promise<Record<string, unknown>>> = {
  es: async () => (await import('./locales/es.json', { with: { type: 'json' } })).default,
  ta: async () => (await import('./locales/ta.json', { with: { type: 'json' } })).default,
  hi: async () => (await import('./locales/hi.json', { with: { type: 'json' } })).default,
  ar: async () => (await import('./locales/ar.json', { with: { type: 'json' } })).default,
};

let initialized = false;

export function ensureI18nInitializedSync(): typeof i18n {
  if (!initialized) {
    initialized = true;
    void i18n.use(initReactI18next).init({
      resources: { en: { translation: en } },
      lng: 'en',
      fallbackLng: 'en',
      initImmediate: false,
      interpolation: {
        escapeValue: false,
      },
      react: {
        useSuspense: false,
      },
    });
  }
  return i18n;
}

export async function ensureLocaleLoaded(locale: string): Promise<string> {
  ensureI18nInitializedSync();
  const normalized = SUPPORTED_LOCALES.includes(locale as (typeof SUPPORTED_LOCALES)[number])
    ? locale
    : 'en';
  if (normalized !== 'en' && !i18n.hasResourceBundle(normalized, 'translation')) {
    const loader = LOADERS[normalized];
    if (loader) {
      const bundle = await loader();
      i18n.addResourceBundle(normalized, 'translation', bundle, true, true);
    }
  }
  return normalized;
}

export async function initCommunityI18n(initialLocale = 'en') {
  ensureI18nInitializedSync();
  const target = await ensureLocaleLoaded(initialLocale);
  if (i18n.language !== target) {
    await i18n.changeLanguage(target);
  }
  applyDocumentDirection(target);
  return i18n;
}

export function applyDocumentDirection(locale: string): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale;
  document.documentElement.dir = isRtlLocale(locale) ? 'rtl' : 'ltr';
}

export * from './formatters.js';
export { i18n, I18nextProvider, useTranslation };
