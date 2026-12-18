import { LanguageCode } from '../types/domain';
import { en, TranslationDictionary } from './en';

const dictionaries: Record<LanguageCode, TranslationDictionary> = {
  EN: en,
  // Placeholders ready for Phase 5+ localized strings; safely falls back to English
  HI: en,
  TE: en,
};

const speechLocaleMap: Record<LanguageCode, string> = {
  EN: 'en-IN',
  HI: 'hi-IN',
  TE: 'te-IN',
};

export function getTranslations(language: LanguageCode = 'EN'): TranslationDictionary {
  return dictionaries[language] ?? en;
}

export function getSpeechLocale(language: LanguageCode = 'EN'): string {
  return speechLocaleMap[language] ?? 'en-IN';
}
