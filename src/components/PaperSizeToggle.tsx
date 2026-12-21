import React from 'react';
import { PaperSize } from '../utils/paperSize';
import { useLanguage } from '../context/LanguageContext';

interface PaperSizeToggleProps {
  value: PaperSize;
  onChange: (size: PaperSize) => void;
  className?: string;
}

export const PaperSizeToggle: React.FC<PaperSizeToggleProps> = ({
  value,
  onChange,
  className = '',
}) => {
  const { t } = useLanguage();

  return (
    <div
      className={`inline-flex items-center p-0.5 rounded-xl bg-slate-950 border border-slate-700/80 shrink-0 ${className}`}
      role="group"
      aria-label={t('paper.label')}
      title={t('paper.label')}
    >
      <button
        type="button"
        onClick={() => onChange('a4')}
        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
          value === 'a4'
            ? 'bg-amber-600 text-white shadow-xs'
            : 'text-slate-400 hover:text-white'
        }`}
      >
        {t('paper.a4')}
      </button>
      <button
        type="button"
        onClick={() => onChange('a5')}
        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
          value === 'a5'
            ? 'bg-amber-600 text-white shadow-xs'
            : 'text-slate-400 hover:text-white'
        }`}
      >
        {t('paper.a5')}
      </button>
    </div>
  );
};
