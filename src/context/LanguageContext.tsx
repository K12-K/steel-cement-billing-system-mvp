import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { Language, TranslationKey, translations, serverMessageMapGu } from '../i18n/translations';

const STORAGE_KEY = 'steel_cement_language';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  tCategory: (category: string) => string;
  tPaymentStatus: (status: string) => string;
  tPaymentMode: (mode: string) => string;
  tStockTxType: (txType: string) => string;
  tKhataTxType: (txType: string) => string;
  tCloseAction: (action: string) => string;
  tServerMessage: (message: string | undefined | null) => string;
  dateLocale: string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'gu' || saved === 'en') {
      return saved;
    }
  } catch {
    // ignore storage access errors
  }
  // Gujarati is the default language for first-time visitors
  return 'gu';
}

export const LanguageProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage access errors
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'gu' ? 'en' : 'gu');
  }, [language, setLanguage]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = translations[language]['app.title'];
  }, [language]);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>): string => {
      const dict = translations[language] as Record<string, string>;
      const fallback = translations.en as Record<string, string>;
      let value = dict[key] ?? fallback[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          value = value.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v));
        }
      }
      return value;
    },
    [language]
  );

  const tByPrefix = useCallback(
    (prefix: string, raw: string): string => {
      const key = `${prefix}.${raw}` as TranslationKey;
      const dict = translations[language] as Record<string, string>;
      if (dict[key]) return dict[key];
      return raw;
    },
    [language]
  );

  const tCategory = useCallback((category: string) => tByPrefix('cat', category), [tByPrefix]);
  const tPaymentStatus = useCallback((status: string) => tByPrefix('status', status), [tByPrefix]);
  const tPaymentMode = useCallback((mode: string) => tByPrefix('mode', mode), [tByPrefix]);
  const tStockTxType = useCallback((txType: string) => tByPrefix('stockTx', txType), [tByPrefix]);
  const tKhataTxType = useCallback((txType: string) => tByPrefix('khataTx', txType), [tByPrefix]);
  const tCloseAction = useCallback((action: string) => tByPrefix('closeAction', action), [tByPrefix]);

  const tServerMessage = useCallback(
    (message: string | undefined | null): string => {
      if (!message) return '';
      if (language !== 'gu') return message;
      const trimmed = message.trim();
      for (const rule of serverMessageMapGu) {
        const match = trimmed.match(rule.match);
        if (match) {
          return rule.replace(match);
        }
      }
      return message;
    },
    [language]
  );

  const dateLocale = language === 'gu' ? 'gu-IN' : 'en-IN';

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        toggleLanguage,
        t,
        tCategory,
        tPaymentStatus,
        tPaymentMode,
        tStockTxType,
        tKhataTxType,
        tCloseAction,
        tServerMessage,
        dateLocale,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextType {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
