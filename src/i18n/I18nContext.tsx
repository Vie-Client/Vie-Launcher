import React, { createContext, useContext } from 'react';
import type { LanguageCode } from '@shared/types';
import {
  formatTranslation,
  getTranslations,
  type TranslationKey,
  type TranslationVars,
} from './translations';

export interface I18nValue {
  language: LanguageCode;
  t: (key: TranslationKey, vars?: TranslationVars) => string;
}

export const I18nContext = createContext<I18nValue>({
  language: 'vi',
  t: (k, vars) => formatTranslation(getTranslations('vi')[k], vars),
});

export function I18nProvider({
  language,
  children,
}: {
  language: LanguageCode;
  children: React.ReactNode;
}) {
  const dict = getTranslations(language);
  return (
    <I18nContext.Provider
      value={{
        language,
        t: (k, vars) => formatTranslation(dict[k], vars),
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
