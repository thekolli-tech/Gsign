import React, { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, Mail, ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ThemeLogo } from '../shared/ThemeLogo';
import {
  LEGAL_EFFECTIVE_DATE,
  LEGAL_POLICIES,
  LEGAL_REFERENCE_SOURCES,
  LegalPolicySlug,
  getLegalPolicyBySlug,
} from '../../data/legalPolicies';

interface LegalViewProps {
  mode: 'privacy' | 'terms';
}

function resolveSlugFromLocation(fallbackMode: 'privacy' | 'terms'): LegalPolicySlug {
  if (typeof window !== 'undefined') {
    const path = window.location.pathname.toLowerCase();
    if (path.startsWith('/legal/')) {
      const candidate = path.slice('/legal/'.length).replace(/\/+$/, '');
      if (LEGAL_POLICIES.some((p) => p.slug === candidate)) {
        return candidate as LegalPolicySlug;
      }
    }
    if (path === '/privacy') return 'privacy';
    if (path === '/terms') return 'terms';
  }
  return fallbackMode === 'privacy' ? 'privacy' : 'terms';
}

export const LegalView: React.FC<LegalViewProps> = ({ mode }) => {
  const { setActiveView, setPreselectedPlan } = useApp();
  const [selectedSlug, setSelectedSlug] = useState<LegalPolicySlug>(() =>
    resolveSlugFromLocation(mode),
  );

  useEffect(() => {
    setSelectedSlug(resolveSlugFromLocation(mode));
  }, [mode]);

  const activePolicy = getLegalPolicyBySlug(selectedSlug);

  const handleSelectPolicy = (slug: LegalPolicySlug) => {
    setSelectedSlug(slug);
    if (typeof window !== 'undefined' && window.history) {
      try {
        const view = slug === 'privacy' ? 'privacy_policy' : 'terms_conditions';
        window.history.pushState({ gsignView: view }, '', `/legal/${slug}`);
      } catch {
        // ignore history errors
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col glass-canvas text-[#2b1b1e] dark:text-[#f6d5dc] antialiased">
      <header className="sticky top-0 z-30 border-b border-[#e8a8b8]/60 dark:border-[#c86b82]/25 bg-white/85 dark:bg-[#2b1b1e]/90 backdrop-blur-2xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveView('landing')}
            className="flex items-center gap-2.5 focus:outline-none cursor-pointer"
          >
            <ThemeLogo alt="GSIGN" className="h-8 w-8 object-contain" />
            <div className="text-left leading-none">
              <span className="text-lg font-extrabold tracking-tight text-[#7a1e33] dark:text-[#e8a8b8]">
                GSign
              </span>
              <span className="block text-[9px] font-bold uppercase tracking-widest opacity-70">
                Legal &amp; Compliance
              </span>
            </div>
          </button>

          <div className="flex items-center gap-3 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveView('landing')}
              className="hover:text-[#7a1e33] dark:hover:text-[#e8a8b8] transition-colors cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => setActiveView('pricing')}
              className="hover:text-[#7a1e33] dark:hover:text-[#e8a8b8] transition-colors cursor-pointer"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => setActiveView('contact_sales')}
              className="hidden sm:inline hover:text-[#7a1e33] dark:hover:text-[#e8a8b8] transition-colors cursor-pointer"
            >
              Contact Sales
            </button>
            <button
              type="button"
              onClick={() => setActiveView('signin')}
              className="hover:text-[#7a1e33] dark:hover:text-[#e8a8b8] transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setPreselectedPlan(null);
                setActiveView('register_company');
              }}
              className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#7a1e33] to-[#9e3f55] text-white font-bold shadow-xs hover:opacity-95 cursor-pointer"
            >
              Register Company
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <button
          type="button"
          onClick={() => setActiveView('landing')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7a1e33] dark:text-[#e8a8b8] hover:underline cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Back to GSign Home</span>
        </button>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Left Sticky Policy Directory (All 12 Policies) */}
          <aside className="lg:col-span-4 lg:sticky lg:top-20 rounded-3xl border border-[#c86b82]/35 dark:border-[#e8a8b8]/20 bg-white/80 dark:bg-[#2b1b1e]/85 p-4 backdrop-blur-2xl shadow-sm">
            <div className="px-2 pb-3 border-b border-[#e8a8b8]/50 dark:border-[#c86b82]/25">
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9e3f55] dark:text-[#e8a8b8]">
                GSign Legal Center
              </div>
              <div className="mt-0.5 text-xs font-semibold opacity-75">
                Genemax IT Solution Private Limited
              </div>
            </div>

            <nav aria-label="Legal Policies" className="mt-3 space-y-1">
              {LEGAL_POLICIES.map((doc) => {
                const isActive = doc.slug === activePolicy.slug;
                return (
                  <button
                    key={doc.slug}
                    type="button"
                    onClick={() => handleSelectPolicy(doc.slug)}
                    className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#7a1e33] text-white dark:bg-[#e8a8b8] dark:text-[#2b1b1e] font-bold shadow-xs'
                        : 'hover:bg-[#fdf5f7] dark:hover:bg-[#3b2429]/80 font-medium opacity-85 hover:opacity-100'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-75">{doc.number}</span>
                    <span className="truncate">{doc.shortTitle}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Right Policy Reader */}
          <article className="lg:col-span-8 rounded-3xl border border-[#c86b82]/40 dark:border-[#e8a8b8]/25 bg-white/88 dark:bg-[#2f1d21]/90 p-6 sm:p-8 backdrop-blur-2xl shadow-lg space-y-6">
            <div className="border-b border-[#e8a8b8]/50 dark:border-[#c86b82]/25 pb-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c86b82]/40 bg-[#fdf5f7] dark:bg-[#3b2429] px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#7a1e33] dark:text-[#e8a8b8]">
                  <ShieldCheck size={12} />
                  <span>Document {activePolicy.number} · {activePolicy.path}</span>
                </span>
                <span className="font-mono text-[11px] opacity-70">
                  Effective: {LEGAL_EFFECTIVE_DATE}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#7a1e33] dark:text-[#e8a8b8]">
                {activePolicy.title}
              </h1>
              <p className="text-sm leading-relaxed opacity-85">{activePolicy.intro}</p>
            </div>

            <div className="space-y-5">
              {activePolicy.sections.map((sec) => (
                <section key={sec.heading} className="space-y-2">
                  <h2 className="text-base font-bold text-[#2b1b1e] dark:text-[#f6d5dc]">
                    {sec.heading}
                  </h2>
                  {sec.body && (
                    <p className="text-sm leading-relaxed text-[#2b1b1e]/80 dark:text-[#f6d5dc]/85">
                      {sec.body}
                    </p>
                  )}
                  {sec.bullets && (
                    <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#2b1b1e]/80 dark:text-[#f6d5dc]/85">
                      {sec.bullets.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            {/* Policy Contact & Reference Footer */}
            <div className="border-t border-[#e8a8b8]/50 dark:border-[#c86b82]/25 pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#c86b82]/35 bg-[#fdf5f7]/80 dark:bg-[#26161a]/80 p-4 text-xs">
                <div>
                  <div className="font-bold text-[#7a1e33] dark:text-[#e8a8b8]">
                    Genemax IT Solution Private Limited
                  </div>
                  <div className="opacity-75">
                    Product: GSign (https://www.gsign.in) · Bengaluru, Karnataka, India
                  </div>
                </div>
                <a
                  href={`mailto:${activePolicy.contactEmail}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#c86b82]/40 bg-white dark:bg-[#3b2429] px-3.5 py-1.5 font-semibold text-[#7a1e33] dark:text-[#e8a8b8] hover:border-[#7a1e33]"
                >
                  <Mail size={12} />
                  <span>{activePolicy.contactEmail}</span>
                </a>
              </div>

              <div className="space-y-2">
                <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#9e3f55] dark:text-[#e8a8b8]">
                  Official Indian Legal Reference Sources
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {LEGAL_REFERENCE_SOURCES.map((ref) => (
                    <a
                      key={ref.url}
                      href={ref.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#e8a8b8]/45 dark:border-[#c86b82]/20 px-3 py-2 text-xs hover:border-[#7a1e33] dark:hover:border-[#e8a8b8] transition-colors"
                    >
                      <span className="truncate font-medium">{ref.title}</span>
                      <ExternalLink size={12} className="shrink-0 opacity-60" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </article>
        </div>
      </main>
    </div>
  );
};
