import React from 'react';
import gsignLogo from '../../assets/gsign_logo.png';

interface LandingFooterProps {
  onScrollToSection: (sectionId: string) => void;
  onNavigate: (
    view: 'signin' | 'register_company' | 'pricing' | 'contact_sales' | 'privacy_policy' | 'terms_conditions',
  ) => void;
}

export const LandingFooter: React.FC<LandingFooterProps> = ({
  onScrollToSection,
  onNavigate,
}) => {
  return (
    <footer className="pb-8 pt-6 px-3 sm:px-6">
      <div className="mx-auto max-w-6xl rounded-[28px] glass-panel px-6 py-10 sm:px-10">
        <div className="grid gap-8 sm:grid-cols-4">
          {/* Brand Column */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <img src={gsignLogo} alt="GSIGN" className="h-7 w-7 rounded-md object-contain" />
              <span className="text-sm font-bold text-slate-950">GSIGN</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              Enterprise agreement management and electronic signing platform by Genemax IT Solution Private Limited.
            </p>
          </div>

          {/* Product Column */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-950">Product</h4>
            <ul className="space-y-2 text-xs text-slate-500">
              <li>
                <button
                  type="button"
                  onClick={() => onScrollToSection('features')}
                  className="transition-colors hover:text-slate-950"
                >
                  Features
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onScrollToSection('how-it-works')}
                  className="transition-colors hover:text-slate-950"
                >
                  How It Works
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('pricing')}
                  className="transition-colors hover:text-slate-950"
                >
                  Pricing
                </button>
              </li>
            </ul>
          </div>

          {/* Legal Column */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-950">Legal</h4>
            <ul className="space-y-2 text-xs text-slate-500">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('privacy_policy')}
                  className="transition-colors hover:text-slate-950"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('terms_conditions')}
                  className="transition-colors hover:text-slate-950"
                >
                  Terms &amp; Conditions
                </button>
              </li>
            </ul>
          </div>

          {/* Support / Account Column */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-950">Workspace &amp; Support</h4>
            <ul className="space-y-2 text-xs text-slate-500">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('signin')}
                  className="transition-colors hover:text-slate-950"
                >
                  Sign In
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('register_company')}
                  className="transition-colors hover:text-slate-950"
                >
                  Register Company
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('contact_sales')}
                  className="transition-colors hover:text-slate-950"
                >
                  Contact Sales
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-slate-200/80 pt-6 text-xs text-slate-500">
          &copy; 2026 GSIGN &middot; Genemax IT Solution Private Limited &middot; All rights reserved.
        </div>
      </div>
    </footer>
  );
};
