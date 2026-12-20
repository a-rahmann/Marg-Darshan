import { LanguageCode } from '../types/domain';
import { en, TranslationDictionary } from './en';
import { hi } from './hi';
import { te } from './te';

const dictionaries: Record<LanguageCode, TranslationDictionary> = {
  EN: en,
  HI: hi,
  TE: te,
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
