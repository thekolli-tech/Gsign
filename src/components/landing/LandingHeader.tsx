import React, { useState } from 'react';
import { ArrowRight, ChevronDown, Menu, Moon, Sun, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import gsignLogo from '../../assets/gsign_logo.png';

interface LandingHeaderProps {
  onScrollToSection: (sectionId: string) => void;
  onSignIn: () => void;
  onRegister: () => void;
  onContactSales: () => void;
}

export const LandingHeader: React.FC<LandingHeaderProps> = ({
  onScrollToSection,
  onSignIn,
  onRegister,
  onContactSales,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme, toggleTheme } = useApp();

  const handleSectionClick = (id: string) => {
    setMobileMenuOpen(false);
    onScrollToSection(id);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[#E8A8B8]/60 dark:border-[#C86B82]/25 bg-white/80 dark:bg-[#2B1B1E]/88 backdrop-blur-2xl shadow-[inset_0_-1px_0_rgba(200,107,130,0.18)]">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => handleSectionClick('top')}
          className="flex shrink-0 items-center gap-2.5 focus:outline-none cursor-pointer"
          aria-label="GSign Home"
        >
          <img src={gsignLogo} alt="GSign" className="h-9 w-9 rounded-xl object-contain dark:bg-white/95 dark:p-0.5" />
          <div className="text-left leading-none">
            <span className="text-xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC]">
              <span className="text-[#9E3F55] dark:text-[#E8A8B8]">G</span>Sign
            </span>
            <span className="block text-[9px] font-semibold uppercase tracking-widest text-[#C86B82] dark:text-[#E8A8B8]/75">
              by GENEMAX
            </span>
          </div>
        </button>

        <nav aria-label="Primary" className="hidden items-center gap-6 text-sm font-medium text-[#2B1B1E]/80 dark:text-[#F6D5DC]/85 lg:flex">
          <button
            type="button"
            onClick={() => handleSectionClick('top')}
            className="text-[#9E3F55] dark:text-[#E8A8B8] font-semibold transition-colors hover:text-[#7A1E33] dark:hover:text-white cursor-pointer"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleSectionClick('features')}
            className="inline-flex items-center gap-1 transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer"
          >
            <span>AI Assistant</span>
          </button>
          <button
            type="button"
            onClick={() => handleSectionClick('features')}
            className="inline-flex items-center gap-1 transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer"
          >
            <span>Features</span>
            <ChevronDown size={13} className="text-[#C86B82] dark:text-[#E8A8B8]/80" />
          </button>
          <button
            type="button"
            onClick={() => handleSectionClick('solutions')}
            className="inline-flex items-center gap-1 transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer"
          >
            <span>Solutions</span>
            <ChevronDown size={13} className="text-[#C86B82] dark:text-[#E8A8B8]/80" />
          </button>
          <button
            type="button"
            onClick={() => handleSectionClick('pricing')}
            className="transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer"
          >
            Pricing
          </button>
          <button
            type="button"
            onClick={() => handleSectionClick('how-it-works')}
            className="inline-flex items-center gap-1 transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer"
          >
            <span>Resources</span>
            <ChevronDown size={13} className="text-[#C86B82] dark:text-[#E8A8B8]/80" />
          </button>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E8A8B8] dark:border-[#C86B82]/40 bg-[#FDF5F7] dark:bg-[#3B2429] text-[#9E3F55] dark:text-[#F6D5DC] transition-colors hover:bg-[#F6D5DC] dark:hover:bg-[#4A2C33] cursor-pointer"
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <button
            type="button"
            onClick={onSignIn}
            className="hidden sm:inline-flex h-9 items-center rounded-full border border-[#E8A8B8] dark:border-[#C86B82]/40 bg-white dark:bg-[#3B2429] px-4 text-xs font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] transition-colors hover:bg-[#F6D5DC]/50 dark:hover:bg-[#4A2C33] cursor-pointer"
          >
            Login
          </button>
          <button
            type="button"
            onClick={onRegister}
            className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-4 text-xs font-semibold text-white shadow-sm shadow-[#9E3F55]/30 transition-all hover:from-[#B04D65] hover:to-[#7A1E33] cursor-pointer"
          >
            <span>Get Started</span>
            <ArrowRight size={13} />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-slate-100 lg:hidden cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-[#E8A8B8]/50 dark:border-[#C86B82]/25 bg-white dark:bg-[#2B1B1E] px-4 py-4 shadow-lg lg:hidden">
          <nav aria-label="Mobile" className="grid grid-cols-1 gap-1 text-sm font-medium text-[#2B1B1E] dark:text-[#F6D5DC]">
            <button type="button" onClick={() => handleSectionClick('features')} className="rounded-lg px-3 py-2 text-left hover:bg-violet-50">
              Features
            </button>
            <button type="button" onClick={() => handleSectionClick('how-it-works')} className="rounded-lg px-3 py-2 text-left hover:bg-violet-50">
              How It Works
            </button>
            <button type="button" onClick={() => handleSectionClick('solutions')} className="rounded-lg px-3 py-2 text-left hover:bg-violet-50">
              Solutions
            </button>
            <button type="button" onClick={() => handleSectionClick('pricing')} className="rounded-lg px-3 py-2 text-left hover:bg-violet-50">
              Pricing
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onContactSales();
              }}
              className="rounded-lg px-3 py-2 text-left hover:bg-violet-50"
            >
              Contact Sales
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignIn();
                }}
                className="h-10 rounded-full border border-[#E8A8B8] dark:border-[#C86B82]/40 text-xs font-semibold text-[#2B1B1E] dark:text-[#F6D5DC]"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onRegister();
                }}
                className="h-10 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] text-xs font-semibold text-white"
              >
                Get Started
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};
