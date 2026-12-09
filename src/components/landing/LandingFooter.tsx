import React from 'react';
import { ArrowRight } from 'lucide-react';
import { ActiveView } from '../../context/AppContext';
import { ThemeLogo } from '../shared/ThemeLogo';

interface LandingFooterProps {
  onScrollToSection: (sectionId: string) => void;
  onNavigate: (view: ActiveView) => void;
}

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
    <>
      {/* Lighter Burgundy & Rose Bottom CTA Banner */}
      <div className="pt-4 pb-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col items-center justify-between gap-4 rounded-3xl border border-[#C86B82]/45 bg-gradient-to-r from-[#F6D5DC] via-[#E8A8B8] to-[#D9899C] dark:from-[#3B2429] dark:via-[#4A2C33] dark:to-[#2B1B1E] px-6 py-8 text-center text-[#2B1B1E] dark:text-[#F6D5DC] shadow-xl sm:flex-row sm:px-10 sm:text-left">
            <div>
              <h2 className="text-xl font-extrabold text-[#2B1B1E] dark:text-[#F6D5DC] sm:text-2xl">
                Ready to Make Agreements Smarter?
              </h2>
              <p className="mt-1 text-xs text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80 sm:text-sm">
                Experience a simpler way to create, sign and manage documents.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('register_company')}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-6 text-xs font-semibold text-white shadow-lg shadow-[#9E3F55]/30 transition-all hover:from-[#B04D65] hover:to-[#7A1E33] cursor-pointer"
            >
              <span>Get Started with GSign AI</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Lighter Burgundy & Rose Footer */}
      <footer className="relative overflow-hidden border-t border-[#E8A8B8]/60 dark:border-[#C86B82]/25 bg-gradient-to-b from-[#F6D5DC] via-[#E8A8B8]/85 to-[#D9899C] dark:from-[#3B2429] dark:via-[#2B1B1E] dark:to-[#1D1114] text-[#2B1B1E] dark:text-[#F6D5DC]">
        <div className="pointer-events-none absolute -top-24 left-1/4 h-64 w-64 rounded-full bg-[#C86B82]/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/4 h-64 w-64 rounded-full bg-[#9E3F55]/20 blur-3xl" />

        <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
            {/* Brand Card */}
            <div className="lg:col-span-4 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/90 dark:bg-transparent p-1 dark:p-0 shadow-sm dark:shadow-none ring-1 ring-[#C86B82]/30 dark:ring-0">
                  <ThemeLogo alt="GSign" className="h-full w-full object-contain" />
                </div>
                <div>
                  <span className="text-xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC]">GSign</span>
                  <span className="block text-[9px] font-semibold uppercase tracking-[0.2em] text-[#7A1E33] dark:text-[#E8A8B8]">
                    by GENEMAX
                  </span>
                </div>
              </div>
              <p className="max-w-xs text-xs leading-relaxed text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
                Your intelligent platform for AI-assisted agreements, digital signatures, and secure enterprise document vaults.
              </p>
              <a
                href="https://wa.me/918884430619"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full liquid-glass-dark px-3.5 py-1.5 text-[11px] font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] transition-colors hover:bg-white/85 dark:hover:bg-[#4A2C33]"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                <span>WhatsApp Support · +91 88844 30619</span>
              </a>
            </div>

            {/* Links */}
            <div className="lg:col-span-2">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7A1E33] dark:text-[#E8A8B8]">Product</h3>
              <ul className="mt-3.5 space-y-2.5 text-xs text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
                <li>
                  <button type="button" onClick={() => onScrollToSection('features')} className="transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer">
                    Features
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onScrollToSection('how-it-works')} className="transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer">
                    AI Assistant
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('pricing')} className="transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer">
                    Pricing
                  </button>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7A1E33] dark:text-[#E8A8B8]">Solutions</h3>
              <ul className="mt-3.5 space-y-2.5 text-xs text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
                <li>
                  <button type="button" onClick={() => onScrollToSection('solutions')} className="transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer">
                    HR &amp; Recruitment
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onScrollToSection('solutions')} className="transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer">
                    Legal
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onScrollToSection('solutions')} className="transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer">
                    Businesses
                  </button>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7A1E33] dark:text-[#E8A8B8]">Support</h3>
              <ul className="mt-3.5 space-y-2.5 text-xs text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
                <li>
                  <button type="button" onClick={() => onNavigate('contact_sales')} className="transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer">
                    Contact Us
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('signin')} className="transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer">
                    Sign In
                  </button>
                </li>
                <li>
                  <a
                    href="https://wa.me/918884430619"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-[#2B1B1E] dark:hover:text-white"
                  >
                    WhatsApp Support
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7A1E33] dark:text-[#E8A8B8]">Legal</h3>
              <ul className="mt-3.5 space-y-2 text-xs text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
                {[
                  ['terms', 'Terms & Conditions'],
                  ['privacy', 'Privacy Policy'],
                  ['electronic-signature-disclosure', 'E-Signature Disclosure'],
                  ['ai-usage', 'AI Usage Policy'],
                  ['acceptable-use', 'Acceptable Use'],
                  ['cookies', 'Cookie Policy'],
                  ['subscription-refunds', 'Billing & Refunds'],
                  ['retention-deletion', 'Retention & Deletion'],
                  ['data-processing-agreement', 'Data Processing (DPA)'],
                  ['security', 'Security Policy'],
                  ['grievance', 'Grievance Redressal'],
                  ['disclaimer', 'Legal Disclaimer'],
                ].map(([slug, label]) => (
                  <li key={slug}>
                    <button
                      type="button"
                      onClick={() => openLegalPolicy(slug)}
                      className="transition-colors hover:text-[#2B1B1E] dark:hover:text-white cursor-pointer text-left"
                    >
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-10 rounded-2xl liquid-glass-dark px-5 py-3.5 flex flex-col items-center justify-between gap-2 text-[11px] text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85 sm:flex-row">
            <span>© 2026 GSign. All rights reserved.</span>
            <span>Powered by Genemax IT Solution Pvt. Ltd.</span>
          </div>
        </div>
      </footer>
    </>
  );
};
