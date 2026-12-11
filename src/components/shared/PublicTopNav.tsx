import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ThemeLogo } from './ThemeLogo';

interface PublicTopNavProps {
  active: 'signin' | 'register_company' | 'pricing';
}

export const PublicTopNav: React.FC<PublicTopNavProps> = ({ active }) => {
  const { branding, setActiveView, setPreselectedPlan, theme, toggleTheme } = useApp();

  return (
    <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-2 py-2.5 px-3 sm:px-4 rounded-2xl glass-panel">
      <div className="flex items-center shrink-0">
        <ThemeLogo
          customLogoUrl={branding.logoUrl}
          alt="GSIGN"
          className="h-7 sm:h-8 w-auto max-w-[130px] sm:max-w-[160px] object-contain cursor-pointer"
          onClick={() => setActiveView('signin')}
        />
      </div>

      <nav className="flex items-center gap-1.5 sm:gap-2.5 text-xs font-medium">
        <button
          type="button"
          onClick={() => setActiveView('pricing')}
          className={`px-2.5 sm:px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
            active === 'pricing'
              ? 'bg-brand-600/10 text-brand-700 dark:text-brand-300 font-semibold'
              : 'text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400'
          }`}
        >
          Pricing
        </button>

        <button
          type="button"
          onClick={() => setActiveView('signin')}
          className={`px-2.5 sm:px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
            active === 'signin'
              ? 'bg-brand-600/10 text-brand-700 dark:text-brand-300 font-semibold'
              : 'text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400'
          }`}
        >
          Sign in
        </button>

        <button
          type="button"
          onClick={() => {
            setPreselectedPlan(null);
            setActiveView('register_company');
          }}
          className={`glass-btn-primary whitespace-nowrap shrink-0 px-2.5 sm:px-3.5 py-1.5 rounded-xl text-xs cursor-pointer ${
            active === 'register_company' ? 'ring-2 ring-brand-400/50' : ''
          }`}
        >
          Register
        </button>

        <button
          type="button"
          onClick={(e) => toggleTheme(e)}
          aria-label="Toggle color theme"
          className="p-1.5 rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors cursor-pointer shrink-0"
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </nav>
    </header>
  );
};
