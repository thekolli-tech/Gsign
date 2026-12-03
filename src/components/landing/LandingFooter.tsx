import React from 'react';
import { ArrowRight } from 'lucide-react';
import { ActiveView } from '../../context/AppContext';
import gsignLogo from '../../assets/gsign_logo.png';

interface LandingFooterProps {
  onScrollToSection: (sectionId: string) => void;
  onNavigate: (view: ActiveView) => void;
}

const TESTIMONIALS = [
  {
    quote: '"GSign made our HR processes so easy. Highly recommended!"',
    name: 'Priya Sharma',
    role: 'HR Manager',
    initials: 'PS',
  },
  {
    quote: '"Fast, secure and very easy to use."',
    name: 'Rohit Mehta',
    role: 'Business Owner',
    initials: 'RM',
  },
  {
    quote: '"Excellent platform for digital agreements."',
    name: 'Anjali Verma',
    role: 'Legal Consultant',
    initials: 'AV',
  },
];

export const LandingFooter: React.FC<LandingFooterProps> = ({
  onScrollToSection,
  onNavigate,
}) => {
  return (
    <>
      {/* Testimonials */}
      <section className="bg-white py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-violet-700">
              TESTIMONIALS
            </p>
            <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-950">
              Trusted by Businesses Across India
            </h2>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <div
                key={t.name}
                className="flex items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">
                  {t.initials}
                </div>
                <div>
                  <p className="text-xs leading-relaxed text-slate-600">{t.quote}</p>
                  <div className="mt-2.5 text-xs font-bold text-slate-950">{t.name}</div>
                  <div className="text-[11px] text-slate-500">{t.role}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Cosmic Bottom CTA Banner */}
      <div className="bg-white pb-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col items-center justify-between gap-4 rounded-3xl bg-gradient-to-r from-[#170936] via-[#341174] to-[#230b52] px-6 py-8 text-center text-white shadow-xl sm:flex-row sm:px-10 sm:text-left">
            <div>
              <h2 className="text-xl font-extrabold sm:text-2xl">
                Ready to Make Agreements Smarter?
              </h2>
              <p className="mt-1 text-xs text-violet-200 sm:text-sm">
                Experience a simpler way to create, sign and manage documents.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('register_company')}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-violet-500 to-purple-500 px-6 text-xs font-semibold text-white shadow-lg shadow-violet-900/50 transition-all hover:from-violet-400 hover:to-purple-400 cursor-pointer"
            >
              <span>Get Started with GSign AI</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Deep Midnight Footer */}
      <footer className="bg-[#0d081d] text-slate-300">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-6">
            <div className="lg:col-span-2">
              <div className="flex items-center gap-2.5">
                <img src={gsignLogo} alt="GSign" className="h-8 w-8 rounded-lg object-contain" />
                <div>
                  <span className="text-lg font-extrabold text-white">GSign</span>
                  <span className="block text-[9px] uppercase tracking-widest text-slate-400">
                    by GENEMAX
                  </span>
                </div>
              </div>
              <p className="mt-3 max-w-xs text-xs leading-relaxed text-slate-400">
                Your intelligent platform for agreements and digital signatures.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-white">Product</h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li>
                  <button type="button" onClick={() => onScrollToSection('features')} className="hover:text-white cursor-pointer">
                    Features
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onScrollToSection('how-it-works')} className="hover:text-white cursor-pointer">
                    AI Assistant
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('pricing')} className="hover:text-white cursor-pointer">
                    Pricing
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-white">Solutions</h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li>
                  <button type="button" onClick={() => onScrollToSection('solutions')} className="hover:text-white cursor-pointer">
                    HR &amp; Recruitment
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onScrollToSection('solutions')} className="hover:text-white cursor-pointer">
                    Legal
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onScrollToSection('solutions')} className="hover:text-white cursor-pointer">
                    Businesses
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-white">Support</h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li>
                  <button type="button" onClick={() => onNavigate('contact_sales')} className="hover:text-white cursor-pointer">
                    Contact Us
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('signin')} className="hover:text-white cursor-pointer">
                    Sign In
                  </button>
                </li>
                <li>
                  <a
                    href="https://wa.me/918884430619"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white"
                  >
                    WhatsApp Support
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-white">Legal</h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li>
                  <button type="button" onClick={() => onNavigate('privacy_policy')} className="hover:text-white cursor-pointer">
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('terms_conditions')} className="hover:text-white cursor-pointer">
                    Terms &amp; Conditions
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 border-t border-white/10 pt-6 flex flex-col items-center justify-between gap-2 text-[11px] text-slate-400 sm:flex-row">
            <span>© 2026 GSign. All rights reserved.</span>
            <span>Powered by Genemax IT Solution Pvt. Ltd.</span>
          </div>
        </div>
      </footer>
    </>
  );
};
