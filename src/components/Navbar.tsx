import React from 'react';
import { Menu, Plus, Clock, Building2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { LanguageSwitcher } from './LanguageSwitcher';

interface NavbarProps {
  title: string;
  onOpenMobileMenu: () => void;
  onNavigate: (path: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  title,
  onOpenMobileMenu,
  onNavigate,
}) => {
  const { t, dateLocale } = useLanguage();

  const currentDate = new Date().toLocaleDateString(dateLocale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur-md border-b border-slate-800/80 px-4 py-3 md:px-8">
      <div className="flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Mobile hamburger & Page Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onOpenMobileMenu}
            className="p-2 -ml-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-900 md:hidden transition-colors shrink-0"
            aria-label={t('nav.openMenu')}
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 md:hidden shrink-0">
            <div className="w-7 h-7 rounded-lg bg-amber-600 flex items-center justify-center text-white">
              <Building2 className="w-4 h-4" />
            </div>
          </div>

          <div className="min-w-0">
            <h1 className="text-base md:text-lg font-bold text-white tracking-tight truncate">
              {title}
            </h1>
            <p className="text-[11px] text-slate-400 hidden sm:block truncate">
              {t('nav.billingInventoryPortal')} • {currentDate}
            </p>
          </div>
        </div>

        {/* Right: Language Switcher & Quick Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <LanguageSwitcher compact={false} className="hidden sm:inline-flex" />
          <LanguageSwitcher compact={true} className="inline-flex sm:hidden" />

          <button
            onClick={() => onNavigate('pending-payments')}
            className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-700/80 bg-slate-900/60 text-slate-300 hover:text-white hover:bg-slate-800 text-xs font-medium transition-colors cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>{t('nav.pendingPayments')}</span>
          </button>

          <button
            onClick={() => onNavigate('create-bill')}
            className="flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold shadow-md shadow-amber-950/50 transition-all hover:scale-[1.02] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">{t('nav.newBill')}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
