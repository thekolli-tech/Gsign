import React from 'react';
import { ArrowRight } from 'lucide-react';
import { ActiveView } from '../../context/AppContext';
import gsignLogo from '../../assets/gsign_logo.png';

interface LandingFooterProps {
  onScrollToSection: (sectionId: string) => void;
  onNavigate: (view: ActiveView) => void;
}

export const LandingFooter: React.FC<LandingFooterProps> = ({
  onScrollToSection,
  onNavigate,
}) => {
  return (
    <>
      {/* Japanese Sakura Bottom CTA Banner */}
      <div className="pt-4 pb-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col items-center justify-between gap-4 rounded-3xl border border-[#F7B9C4] bg-gradient-to-r from-[#FFF5F8] via-[#FFE4EC] to-[#FADADD] px-6 py-8 text-center text-[#1F1720] shadow-xl sm:flex-row sm:px-10 sm:text-left">
            <div>
              <h2 className="text-xl font-extrabold text-[#1F1720] sm:text-2xl">
                Ready to Make Agreements Smarter?
              </h2>
              <p className="mt-1 text-xs text-[#1F1720]/80 sm:text-sm">
                Experience a simpler way to create, sign and manage documents.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('register_company')}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-[#F291A3] to-[#E25B76] px-6 text-xs font-semibold text-white shadow-lg shadow-rose-300/45 transition-all hover:from-[#E86F87] hover:to-[#C9425F] cursor-pointer"
            >
              <span>Get Started with GSign AI</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Japanese Sakura Footer */}
      <footer className="relative overflow-hidden border-t border-[#F7B9C4]/70 bg-gradient-to-b from-[#FFF5F8] via-[#FFE4EC] to-[#FADADD] text-[#1F1720]">
        <div className="pointer-events-none absolute -top-24 left-1/4 h-64 w-64 rounded-full bg-[#F7B9C4]/35 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/4 h-64 w-64 rounded-full bg-[#F291A3]/25 blur-3xl" />

        <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
            {/* Brand Card */}
            <div className="lg:col-span-4 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/95 p-1.5 shadow-lg ring-1 ring-[#F7B9C4]">
                  <img src={gsignLogo} alt="GSign" className="h-full w-full object-contain" />
                </div>
                <div>
                  <span className="text-xl font-extrabold tracking-tight text-[#1F1720]">GSign</span>
                  <span className="block text-[9px] font-semibold uppercase tracking-[0.2em] text-[#C9425F]">
                    by GENEMAX
                  </span>
                </div>
              </div>
              <p className="max-w-xs text-xs leading-relaxed text-[#1F1720]/80">
                Your intelligent platform for AI-assisted agreements, digital signatures, and secure enterprise document vaults.
              </p>
              <a
                href="https://wa.me/918884430619"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full liquid-glass-dark px-3.5 py-1.5 text-[11px] font-semibold text-black transition-colors hover:bg-white/85"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                <span>WhatsApp Support · +91 88844 30619</span>
              </a>
            </div>

            {/* Links */}
            <div className="lg:col-span-2">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-black">Product</h3>
              <ul className="mt-3.5 space-y-2.5 text-xs text-black/80">
                <li>
                  <button type="button" onClick={() => onScrollToSection('features')} className="transition-colors hover:text-black cursor-pointer">
                    Features
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onScrollToSection('how-it-works')} className="transition-colors hover:text-black cursor-pointer">
                    AI Assistant
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('pricing')} className="transition-colors hover:text-black cursor-pointer">
                    Pricing
                  </button>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-black">Solutions</h3>
              <ul className="mt-3.5 space-y-2.5 text-xs text-black/80">
                <li>
                  <button type="button" onClick={() => onScrollToSection('solutions')} className="transition-colors hover:text-black cursor-pointer">
                    HR &amp; Recruitment
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onScrollToSection('solutions')} className="transition-colors hover:text-black cursor-pointer">
                    Legal
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onScrollToSection('solutions')} className="transition-colors hover:text-black cursor-pointer">
                    Businesses
                  </button>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-black">Support</h3>
              <ul className="mt-3.5 space-y-2.5 text-xs text-black/80">
                <li>
                  <button type="button" onClick={() => onNavigate('contact_sales')} className="transition-colors hover:text-black cursor-pointer">
                    Contact Us
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('signin')} className="transition-colors hover:text-black cursor-pointer">
                    Sign In
                  </button>
                </li>
                <li>
                  <a
                    href="https://wa.me/918884430619"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-black"
                  >
                    WhatsApp Support
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-black">Legal</h3>
              <ul className="mt-3.5 space-y-2.5 text-xs text-black/80">
                <li>
                  <button type="button" onClick={() => onNavigate('privacy_policy')} className="transition-colors hover:text-black cursor-pointer">
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('terms_conditions')} className="transition-colors hover:text-black cursor-pointer">
                    Terms &amp; Conditions
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 rounded-2xl liquid-glass-dark px-5 py-3.5 flex flex-col items-center justify-between gap-2 text-[11px] text-black/85 sm:flex-row">
            <span>© 2026 GSign. All rights reserved.</span>
            <span>Powered by Genemax IT Solution Pvt. Ltd.</span>
          </div>
        </div>
      </footer>
    </>
  );
};
