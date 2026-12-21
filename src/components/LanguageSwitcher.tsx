import React from 'react';
import { Globe } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface LanguageSwitcherProps {
  compact?: boolean;
  className?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ compact = false, className = '' }) => {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div
      className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-900 border border-slate-700/80 ${className}`}
      role="group"
      aria-label={t('app.langToggleLabel')}
    >
      {!compact && <Globe className="w-3.5 h-3.5 text-amber-400 ml-1.5 mr-0.5 shrink-0" />}
      <button
        type="button"
        onClick={() => setLanguage('gu')}
        className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
          language === 'gu'
            ? 'bg-amber-500 text-slate-950 shadow-sm'
            : 'text-slate-300 hover:text-white hover:bg-slate-800'
        }`}
        aria-pressed={language === 'gu'}
      >
        ગુજરાતી
      </button>
      <button
        type="button"
        onClick={() => setLanguage('en')}
        className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
          language === 'en'
            ? 'bg-amber-500 text-slate-950 shadow-sm'
            : 'text-slate-300 hover:text-white hover:bg-slate-800'
        }`}
        aria-pressed={language === 'en'}
      >
        English
      </button>
    </div>
  );
};
