import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Play, ShieldCheck, Zap, Globe, Lock, Sparkles } from 'lucide-react';

interface LandingHeroProps {
  onRegister: () => void;
  onSignIn: () => void;
  onExploreFeatures?: () => void;
}

const HERO_PRESETS = [
  {
    key: 'employment',
    label: 'Employment',
    prompt: '“Create an employment agreement for a new employee with a monthly salary of ₹25,000.”',
    docTitle: 'Employment Agreement',
    badge: 'INK AI Drafted',
    signer: 'Signo',
  },
  {
    key: 'nda',
    label: 'Mutual NDA',
    prompt: '“Draft a Mutual Non-Disclosure Agreement with a 3-year survival period in Bengaluru.”',
    docTitle: 'Mutual Non-Disclosure Agreement',
    badge: '8 Clauses Mapped',
    signer: 'Aarav Mehta',
  },
  {
    key: 'saas',
    label: 'SaaS Contract',
    prompt: '“Generate a SaaS Subscription Agreement with 99.95% SLA and 30-day data export.”',
    docTitle: 'SaaS Subscription Agreement',
    badge: 'SLA & DPA Ready',
    signer: 'Priya Nair',
  },
];

export const LandingHero: React.FC<LandingHeroProps> = ({
  onRegister,
  onExploreFeatures,
}) => {
  const [presetIndex, setPresetIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPresetIndex((prev) => (prev + 1) % HERO_PRESETS.length);
    }, 4800);
    return () => window.clearInterval(timer);
  }, []);

  const activePreset = HERO_PRESETS[presetIndex];

  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-[#F6D5DC] via-[#E8A8B8] to-[#D9899C] dark:from-[#3B2429] dark:via-[#4A2C33] dark:to-[#2B1B1E] text-[#2B1B1E] dark:text-[#F6D5DC]">
        {/* Ambient Lighter Burgundy & Rose glows */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#C86B82]/35 dark:bg-[#C86B82]/25 blur-3xl landing-ambient-drift" />
        <div
          className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-[#9E3F55]/25 dark:bg-[#9E3F55]/30 blur-3xl landing-ambient-drift"
          style={{ animationDelay: '-6s' }}
        />

        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Left Copy */}
            <div className="text-center lg:col-span-6 lg:text-left">
              <div
                className="inline-flex items-center gap-2 rounded-full liquid-glass-dark px-3.5 py-1 text-xs font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] landing-hero-in"
                style={{ animationDelay: '0ms' }}
              >
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#9E3F55] opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#9E3F55] dark:bg-[#E8A8B8]" />
                </span>
                <Sparkles size={13} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
                <span>AI Powered Platform · INK</span>
              </div>

              <h1
                className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC] sm:text-5xl lg:text-[54px] landing-hero-in"
                style={{ animationDelay: '90ms' }}
              >
                Agreements Made{' '}
                <span className="text-[#7A1E33] dark:text-[#E8A8B8]">
                  Smarter.
                </span>
                <br />
                Signatures Made{' '}
                <span className="text-[#7A1E33] dark:text-[#E8A8B8]">
                  Simpler.
                </span>
              </h1>

              <p
                className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80 sm:text-base lg:mx-0 landing-hero-in"
                style={{ animationDelay: '180ms' }}
              >
                Create, understand, sign and manage your agreements with the power of AI.
              </p>

              <div
                className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start landing-hero-in"
                style={{ animationDelay: '260ms' }}
              >
                <button
                  type="button"
                  onClick={onRegister}
                  className="group landing-cta-shine inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-6 text-sm font-semibold text-white shadow-lg shadow-[#9E3F55]/30 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:from-[#B04D65] hover:to-[#7A1E33] active:scale-[0.985] sm:w-auto cursor-pointer"
                >
                  <span>Create with GSign AI</span>
                  <ArrowRight size={15} className="transition-transform duration-200 group-hover:translate-x-1" />
                </button>
                <button
                  type="button"
                  onClick={onExploreFeatures}
                  className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-full liquid-glass-dark px-6 text-sm font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/90 dark:hover:bg-[#4A2C33] active:scale-[0.985] sm:w-auto cursor-pointer"
                >
                  <span>Explore Features</span>
                  <Play size={13} className="fill-current text-[#9E3F55] dark:text-[#E8A8B8] transition-transform duration-200 group-hover:scale-110" />
                </button>
              </div>

              {/* Trust Badges */}
              <div
                className="mt-7 flex items-center justify-center gap-3 lg:justify-start landing-hero-in"
                style={{ animationDelay: '340ms' }}
              >
                <div className="flex -space-x-2">
                  {['PS', 'RM', 'AV', 'AK'].map((initials, i) => (
                    <div
                      key={initials}
                      className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#F6D5DC] dark:border-[#3B2429] text-[10px] font-bold text-white transition-transform duration-200 hover:scale-110 hover:z-10 ${
                        ['bg-[#9E3F55]', 'bg-[#C86B82]', 'bg-[#7A1E33]', 'bg-[#B04D65]'][i]
                      }`}
                    >
                      {initials}
                    </div>
                  ))}
                </div>
                <span className="text-xs font-semibold text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
                  Trusted by 50,000+ Users
                </span>
              </div>
            </div>

            {/* Right Live AI Agreement Preview (robot walks interactively across the page) */}
            <div className="lg:col-span-6 landing-hero-in" style={{ animationDelay: '180ms' }}>
              <div className="relative mx-auto max-w-xl overflow-hidden rounded-3xl liquid-glass-dark p-5 sm:p-6 shadow-2xl landing-float">
                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 dark:bg-[#2B1B1E]/85 px-3 py-1 text-[11px] font-semibold text-[#7A1E33] dark:text-[#F6D5DC] shadow-xs">
                    <Sparkles size={12} />
                    <span>INK AI Prompt</span>
                  </span>
                  <div className="flex items-center gap-1">
                    {HERO_PRESETS.map((preset, idx) => (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => setPresetIndex(idx)}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-all duration-200 cursor-pointer ${
                          idx === presetIndex
                            ? 'bg-[#9E3F55] text-white shadow-xs'
                            : 'bg-white/60 dark:bg-[#2B1B1E]/60 text-[#2B1B1E]/75 dark:text-[#F6D5DC]/75 hover:bg-white/90 dark:hover:bg-[#3B2429]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  key={`prompt-${activePreset.key}`}
                  className="rounded-2xl border border-[#C86B82]/40 bg-white/85 dark:bg-[#2B1B1E]/80 px-4 py-3 text-xs sm:text-sm font-medium text-[#2B1B1E] dark:text-[#F6D5DC] shadow-xs transition-all duration-300"
                >
                  {activePreset.prompt}
                </div>

                <div
                  key={`doc-${activePreset.key}`}
                  className="mt-4 rounded-2xl border border-[#C86B82]/40 bg-white/92 dark:bg-[#3B2429]/92 p-5 shadow-lg transition-all duration-300"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#E8A8B8]/40 dark:border-[#C86B82]/25 pb-3">
                    <h3 className="text-sm sm:text-base font-bold text-[#2B1B1E] dark:text-[#F6D5DC]">
                      {activePreset.docTitle}
                    </h3>
                    <span className="rounded-full bg-[#F6D5DC] dark:bg-[#4A2C33] px-2.5 py-0.5 text-[10px] font-semibold text-[#7A1E33] dark:text-[#E8A8B8]">
                      {activePreset.badge}
                    </span>
                  </div>
                  <div className="mt-3.5 space-y-2">
                    <div className="h-2.5 w-3/4 rounded-full landing-line-shimmer" />
                    <div className="h-2.5 w-full rounded-full landing-line-shimmer" style={{ animationDelay: '0.25s' }} />
                    <div className="h-2.5 w-5/6 rounded-full landing-line-shimmer" style={{ animationDelay: '0.5s' }} />
                    <div className="h-2.5 w-2/3 rounded-full landing-line-shimmer" style={{ animationDelay: '0.75s' }} />
                  </div>
                  <div className="mt-5 flex items-center justify-between gap-3 pt-2">
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-[#2B1B1E]/60 dark:text-[#F6D5DC]/60">
                        Digital Signature
                      </span>
                      <span className="font-serif italic text-xl font-semibold text-[#7A1E33] dark:text-[#F6D5DC]">
                        {activePreset.signer}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm">
                      <CheckCircle2 size={13} />
                      <span>Signed Successfully</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Liquid Glass Trust Strip */}
      <div className="border-b border-[#E8A8B8]/50 dark:border-[#C86B82]/25 bg-white/75 dark:bg-[#2B1B1E]/80 backdrop-blur-2xl">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-4 py-4 sm:grid-cols-4 sm:px-6">
          {[
            { icon: ShieldCheck, label: 'Bank-Grade Security' },
            { icon: Zap, label: 'Instant Processing' },
            { icon: Globe, label: 'Access Anywhere' },
            { icon: Lock, label: 'Your Data, Your Control' },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center justify-center gap-2 text-xs font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] sm:text-sm">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6D5DC] dark:bg-[#3B2429] text-[#9E3F55] dark:text-[#E8A8B8]">
                <Icon size={15} />
              </span>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};
