import React, { createContext, useContext } from 'react';
import type { LanguageCode } from '@shared/types';
import { getTranslations, type TranslationKey } from './translations';

interface I18nValue {
  language: LanguageCode;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nValue>({
  language: 'vi',
  t: (k) => getTranslations('vi')[k],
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
    <I18nContext.Provider value={{ language, t: (k) => dict[k] }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
