import uz from './uz.json';
import en from './en.json';
import type { Locale } from '../types/game';

export type TranslationDict = typeof uz;

const DICTS: Record<Locale, TranslationDict> = {
  uz,
  en,
};

export function getDict(locale: Locale): TranslationDict {
  return DICTS[locale] || DICTS.uz;
}

export function t(locale: Locale, key: string): string {
  const parts = key.split('.');
  let cur: unknown = getDict(locale);
  for (const p of parts) {
    if (cur && typeof cur === 'object' && p in cur) {
      cur = (cur as Record<string, unknown>)[p];
    } else {
      return key;
    }
  }
  return typeof cur === 'string' ? cur : key;
}

export const SUPPORTED_LOCALES: { code: Locale; label: string }[] = [
  { code: 'uz', label: 'UZ' },
  { code: 'en', label: 'EN' },
];
