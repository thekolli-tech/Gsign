import React from 'react';
import { ActiveView } from '../../context/AppContext';
import { ThemeLogo } from '../shared/ThemeLogo';

interface LandingFooterProps {
  onScrollToSection: (sectionId: string) => void;
  onNavigate: (view: ActiveView) => void;
}

const SORTED_LEGAL_LINKS: Array<[string, string]> = [
  ['acceptable-use', 'Acceptable Use'],
  ['ai-usage', 'AI Usage'],
  ['subscription-refunds', 'Billing & Refunds'],
  ['cookies', 'Cookies'],
  ['disclaimer', 'Disclaimer'],
  ['data-processing-agreement', 'DPA'],
  ['electronic-signature-disclosure', 'E-Sign Consent'],
  ['grievance', 'Grievance'],
  ['privacy', 'Privacy Policy'],
  ['retention-deletion', 'Retention'],
  ['security', 'Security'],
  ['terms', 'Terms'],
];

export const LandingFooter: React.FC<LandingFooterProps> = ({
  onScrollToSection,
  onNavigate,
}) => {
  const openLegalPolicy = (slug: string) => {
    if (typeof window !== 'undefined' && window.history) {
      try {
        window.history.pushState(
          { gsignView: slug === 'privacy' ? 'privacy_policy' : 'terms_conditions' },
          '',
          `/legal/${slug}`,
        );
      } catch {
        // ignore history API errors
      }
    }
    onNavigate(slug === 'privacy' ? 'privacy_policy' : 'terms_conditions');
  };

  return (
    <footer className="relative z-10 px-4 sm:px-6 pt-2 pb-8">
      <div className="mx-auto max-w-6xl rounded-3xl border border-[#C86B82]/40 dark:border-[#E8A8B8]/20 bg-white/75 dark:bg-[#26161A]/80 backdrop-blur-2xl shadow-[0_20px_56px_-16px_rgba(122,30,51,0.22)] dark:shadow-[0_24px_60px_-16px_rgba(0,0,0,0.65)] px-6 py-6 sm:px-8 sm:py-7 text-[#2B1B1E] dark:text-[#F6D5DC]">
        <div className="grid gap-6 md:grid-cols-12 items-start">
          {/* Brand */}
          <div className="md:col-span-4 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/90 dark:bg-transparent p-1 dark:p-0 shadow-xs ring-1 ring-[#C86B82]/30 dark:ring-0">
                <ThemeLogo alt="GSign" className="h-full w-full object-contain" />
              </div>
              <div className="leading-none">
                <span className="text-lg font-extrabold tracking-tight">GSign</span>
                <span className="block text-[9px] font-bold uppercase tracking-[0.2em] text-[#7A1E33] dark:text-[#E8A8B8]">
                  by GENEMAX
                </span>
              </div>
            </div>
            <p className="max-w-xs text-[11px] leading-relaxed opacity-75">
              AI-assisted agreements, verified e-signatures, and SHA-256 enterprise document vaults.
            </p>
            <a
              href="https://wa.me/918884430619"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#C86B82]/35 bg-white/70 dark:bg-[#3B2429]/80 px-3 py-1 text-[10px] font-semibold transition-colors hover:border-[#7A1E33]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              <span>WhatsApp · +91 88844 30619</span>
            </a>
          </div>

          {/* Explore Links */}
          <div className="md:col-span-3">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A1E33] dark:text-[#E8A8B8]">
              Explore
            </h3>
            <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] font-medium opacity-80">
              <button type="button" onClick={() => onScrollToSection('features')} className="text-left hover:text-[#7A1E33] dark:hover:text-white cursor-pointer">
                Capabilities
              </button>
              <button type="button" onClick={() => onNavigate('contact_sales')} className="text-left hover:text-[#7A1E33] dark:hover:text-white cursor-pointer">
                Contact Us
              </button>
              <button type="button" onClick={() => onScrollToSection('company-about')} className="text-left hover:text-[#7A1E33] dark:hover:text-white cursor-pointer">
                About
              </button>
              <button type="button" onClick={() => onNavigate('signin')} className="text-left hover:text-[#7A1E33] dark:hover:text-white cursor-pointer">
                Sign In
              </button>
              <button type="button" onClick={() => onNavigate('pricing')} className="text-left hover:text-[#7A1E33] dark:hover:text-white cursor-pointer">
                Pricing
              </button>
              <button type="button" onClick={() => onNavigate('register_company')} className="text-left hover:text-[#7A1E33] dark:hover:text-white cursor-pointer">
                Register
              </button>
            </div>
          </div>

          {/* Cute Compact Sorted Legal Chips */}
          <div className="md:col-span-5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A1E33] dark:text-[#E8A8B8]">
              Legal &amp; Compliance
            </h3>
            <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {SORTED_LEGAL_LINKS.map(([slug, label]) => (
                <button
                  key={slug}
                  type="button"
                  onClick={() => openLegalPolicy(slug)}
                  className="truncate rounded-full border border-[#C86B82]/30 dark:border-[#E8A8B8]/20 bg-white/55 dark:bg-[#3B2429]/60 px-2.5 py-1 text-center text-[10px] font-semibold opacity-85 hover:opacity-100 hover:border-[#7A1E33] dark:hover:border-[#E8A8B8] hover:text-[#7A1E33] dark:hover:text-white transition-all cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 border-t border-[#E8A8B8]/40 dark:border-[#C86B82]/20 pt-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[10px] font-medium opacity-75">
          <span>© 2026 GSign. All rights reserved.</span>
          <span>Powered by Genemax IT Solution Pvt. Ltd.</span>
        </div>
      </div>
    </footer>
  );
};
