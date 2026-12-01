import React, { useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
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

  const handleSectionClick = (id: string) => {
    setMobileMenuOpen(false);
    onScrollToSection(id);
  };

  return (
    <header className="sticky top-3 z-50 px-3 sm:px-6 pt-3">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 rounded-full glass-panel-elevated px-4 sm:px-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => handleSectionClick('top')}
          className="flex shrink-0 items-center gap-2.5 focus:outline-none"
          aria-label="GSIGN Home"
        >
          <img src={gsignLogo} alt="GSIGN" className="h-8 w-8 rounded-lg object-contain" />
          <span className="hidden text-lg font-bold tracking-tight text-slate-950 sm:inline">
            GSIGN
          </span>
          <span className="hidden rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 lg:inline-flex">
            by Genemax IT Solution
          </span>
        </button>

        {/* Desktop Navigation */}
        <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
          <button
            type="button"
            onClick={() => handleSectionClick('features')}
            className="text-sm font-medium text-slate-500 transition-colors hover:text-slate-950"
          >
            Features
          </button>
          <button
            type="button"
            onClick={() => handleSectionClick('how-it-works')}
            className="text-sm font-medium text-slate-500 transition-colors hover:text-slate-950"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => handleSectionClick('pricing')}
            className="text-sm font-medium text-slate-500 transition-colors hover:text-slate-950"
          >
            Pricing
          </button>
          <button
            type="button"
            onClick={() => handleSectionClick('compare')}
            className="text-sm font-medium text-slate-500 transition-colors hover:text-slate-950"
          >
            Compare
          </button>
          <button
            type="button"
            onClick={onContactSales}
            className="text-sm font-medium text-slate-500 transition-colors hover:text-slate-950"
          >
            Contact Sales
          </button>
        </nav>

        {/* Right Actions */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex h-8 items-center rounded-md px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={onRegister}
            className="glass-btn-primary h-9 rounded-full px-4 text-xs"
          >
            <span>Get Started</span>
            <ArrowRight size={13} />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 lg:hidden"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Drawer */}
      {mobileMenuOpen && (
        <div className="mx-auto mt-2 max-w-6xl rounded-3xl glass-panel-elevated px-4 py-3 lg:hidden">
          <nav aria-label="Mobile" className="grid grid-cols-1 gap-1 text-sm font-medium text-slate-700">
            <button
              type="button"
              onClick={() => handleSectionClick('features')}
              className="rounded-md px-3 py-2 text-left hover:bg-slate-50"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => handleSectionClick('how-it-works')}
              className="rounded-md px-3 py-2 text-left hover:bg-slate-50"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => handleSectionClick('pricing')}
              className="rounded-md px-3 py-2 text-left hover:bg-slate-50"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => handleSectionClick('compare')}
              className="rounded-md px-3 py-2 text-left hover:bg-slate-50"
            >
              Compare
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onContactSales();
              }}
              className="rounded-md px-3 py-2 text-left hover:bg-slate-50"
            >
              Contact Sales
            </button>
          </nav>
        </div>
      )}
    </header>
  );
};
