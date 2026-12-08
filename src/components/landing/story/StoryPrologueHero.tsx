import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Play, Sparkles, ChevronDown } from 'lucide-react';
import { SpotlightTiltCard } from '../MotionPrimitives';

interface StoryPrologueHeroProps {
  onRegister: () => void;
  onExploreFeatures: () => void;
}

const HERO_PRESETS = [
  {
    key: 'employment',
    label: 'Employment',
    prompt: '“Create an employment agreement for a new employee with a monthly salary of ₹25,000.”',
    docTitle: 'Employment Agreement',
    badge: 'INK AI Drafted',
    signer: 'Signo',
    svgPath: 'M 8 34 C 18 10, 32 8, 34 26 C 36 42, 48 14, 58 22 C 64 26, 68 18, 76 24 C 84 30, 96 16, 118 22 C 132 26, 146 19, 162 24',
  },
  {
    key: 'nda',
    label: 'Mutual NDA',
    prompt: '“Draft a Mutual Non-Disclosure Agreement with a 3-year survival period in Bengaluru.”',
    docTitle: 'Mutual Non-Disclosure Agreement',
    badge: '8 Clauses Mapped',
    signer: 'Aarav Mehta',
    svgPath: 'M 6 32 L 24 10 L 34 32 M 12 24 L 30 24 M 44 26 C 52 14, 62 34, 74 20 C 82 12, 92 32, 108 20 C 122 10, 138 30, 164 18',
  },
  {
    key: 'saas',
    label: 'SaaS Contract',
    prompt: '“Generate a SaaS Subscription Agreement with 99.95% SLA and 30-day data export.”',
    docTitle: 'SaaS Subscription Agreement',
    badge: 'SLA & DPA Ready',
    signer: 'Priya Nair',
    svgPath: 'M 10 34 L 14 10 C 28 8, 34 22, 14 23 M 38 26 C 46 14, 58 32, 70 18 C 80 30, 96 14, 114 26 C 128 16, 144 28, 166 20',
  },
];

export const StoryPrologueHero: React.FC<StoryPrologueHeroProps> = ({
  onRegister,
  onExploreFeatures,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [scrollRatio, setScrollRatio] = useState(0);
  const [presetIndex, setPresetIndex] = useState(0);
  const [typedLength, setTypedLength] = useState(HERO_PRESETS[0].prompt.length);
  const [mouseOffset, setMouseOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPresetIndex((prev) => (prev + 1) % HERO_PRESETS.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, []);

  const activePreset = HERO_PRESETS[presetIndex];

  useEffect(() => {
    setTypedLength(0);
    const fullLen = activePreset.prompt.length;
    const interval = window.setInterval(() => {
      setTypedLength((prev) => {
        if (prev >= fullLen) {
          window.clearInterval(interval);
          return fullLen;
        }
        return prev + 2;
      });
    }, 18);
    return () => window.clearInterval(interval);
  }, [activePreset.key, activePreset.prompt.length]);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      const el = wrapperRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const totalTravel = Math.max(1, el.offsetHeight - window.innerHeight);
      const progressed = Math.min(1, Math.max(0, -rect.top / totalTravel));
      setScrollRatio(progressed);
    };
    const onScroll = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const showThesis = scrollRatio > 0.48;

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMouseOffset({
      x: ((e.clientX - rect.left) / rect.width - 0.5) * 26,
      y: ((e.clientY - rect.top) / rect.height - 0.5) * 20,
    });
  };

  return (
    <section
      id="prologue"
      ref={wrapperRef}
      onMouseMove={handleMouseMove}
      className="relative lg:h-[185vh]"
    >
      <div className="lg:sticky lg:top-0 lg:min-h-[calc(100vh-4rem)] flex items-center overflow-hidden bg-gradient-to-br from-[#F6D5DC] via-[#E8A8B8] to-[#D9899C] dark:from-[#3B2429] dark:via-[#4A2C33] dark:to-[#2B1B1E] text-[#2B1B1E] dark:text-[#F6D5DC]">
        {/* Ambient Mouse-Parallax Glows */}
        <div
          className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[#C86B82]/35 dark:bg-[#C86B82]/25 blur-3xl transition-transform duration-300 ease-out"
          style={{ transform: `translate3d(${mouseOffset.x}px, ${mouseOffset.y}px, 0)` }}
        />
        <div
          className="pointer-events-none absolute -bottom-24 right-0 h-[420px] w-[420px] rounded-full bg-[#9E3F55]/25 dark:bg-[#9E3F55]/30 blur-3xl transition-transform duration-300 ease-out"
          style={{ transform: `translate3d(${-mouseOffset.x * 1.2}px, ${-mouseOffset.y * 1.2}px, 0)` }}
        />

        <div className="relative mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          {/* Scene A: Hero Prologue */}
          <div
            className={`transition-all duration-500 ${
              showThesis
                ? 'lg:opacity-0 lg:scale-95 lg:pointer-events-none lg:absolute lg:inset-0 lg:px-8 lg:flex lg:items-center'
                : 'opacity-100 scale-100'
            }`}
          >
            <div className="grid w-full items-center gap-10 lg:grid-cols-12">
              <div className="text-center lg:col-span-6 lg:text-left">
                <div className="inline-flex items-center gap-2 rounded-full liquid-glass-dark px-3.5 py-1 text-xs font-semibold landing-hero-in">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#9E3F55] opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#9E3F55] dark:bg-[#E8A8B8]" />
                  </span>
                  <Sparkles size={13} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
                  <span className="font-mono uppercase tracking-wider text-[11px]">PROLOGUE · INK AI PLATFORM</span>
                </div>

                <h1
                  className="mt-5 text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-5xl lg:text-[56px] landing-hero-in"
                  style={{ animationDelay: '90ms' }}
                >
                  Agreements Made{' '}
                  <span className="text-[#7A1E33] dark:text-[#E8A8B8]">Smarter.</span>
                  <br />
                  Signatures Made{' '}
                  <span className="text-[#7A1E33] dark:text-[#E8A8B8]">Simpler.</span>
                </h1>

                <p
                  className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85 sm:text-base lg:mx-0 landing-hero-in"
                  style={{ animationDelay: '180ms' }}
                >
                  Scroll through the story of how a single prompt becomes a clause-mapped agreement, cryptographically signed and sealed inside an immutable vault.
                </p>

                <div
                  className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start landing-hero-in"
                  style={{ animationDelay: '260ms' }}
                >
                  <button
                    type="button"
                    onClick={onRegister}
                    className="group landing-cta-shine inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-6 text-sm font-semibold text-white shadow-lg shadow-[#9E3F55]/30 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl sm:w-auto cursor-pointer"
                  >
                    <span>Start with INK AI</span>
                    <ArrowRight size={15} className="transition-transform duration-200 group-hover:translate-x-1" />
                  </button>
                  <button
                    type="button"
                    onClick={onExploreFeatures}
                    className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-full liquid-glass-dark px-6 text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/90 dark:hover:bg-[#4A2C33] sm:w-auto cursor-pointer"
                  >
                    <span>Explore the Story</span>
                    <Play size={13} className="fill-current text-[#9E3F55] dark:text-[#E8A8B8]" />
                  </button>
                </div>

                <div
                  className="mt-7 flex items-center justify-center gap-3 lg:justify-start landing-hero-in"
                  style={{ animationDelay: '340ms' }}
                >
                  <div className="flex -space-x-2">
                    {['PS', 'RM', 'AV', 'AK'].map((initials, i) => (
                      <div
                        key={initials}
                        className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#F6D5DC] dark:border-[#3B2429] text-[10px] font-bold text-white ${
                          ['bg-[#9E3F55]', 'bg-[#C86B82]', 'bg-[#7A1E33]', 'bg-[#B04D65]'][i]
                        }`}
                      >
                        {initials}
                      </div>
                    ))}
                  </div>
                  <span className="text-xs font-semibold text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
                    Trusted by 50,000+ Users · 94 Agreement Types
                  </span>
                </div>
              </div>

              <div className="lg:col-span-6 landing-hero-in" style={{ animationDelay: '180ms' }}>
                <SpotlightTiltCard maxTilt={5} className="relative mx-auto max-w-xl overflow-hidden rounded-3xl liquid-glass-dark p-5 sm:p-6 shadow-2xl landing-float">
                  <div className="relative z-10 mb-3.5 flex flex-wrap items-center justify-between gap-2">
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
                              ? 'bg-[#9E3F55] text-white shadow-xs scale-105'
                              : 'bg-white/60 dark:bg-[#2B1B1E]/60 text-[#2B1B1E]/75 dark:text-[#F6D5DC]/75 hover:bg-white/90'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative z-10 min-h-[58px] rounded-2xl border border-[#C86B82]/40 bg-white/85 dark:bg-[#2B1B1E]/80 px-4 py-3 text-xs sm:text-sm font-medium shadow-xs">
                    <span>{activePreset.prompt.slice(0, typedLength)}</span>
                    {typedLength < activePreset.prompt.length && (
                      <span className="ml-0.5 inline-block h-3.5 w-[2px] animate-pulse bg-[#9E3F55] align-middle" />
                    )}
                  </div>

                  <div
                    key={`doc-${activePreset.key}`}
                    className="relative z-10 mt-4 rounded-2xl border border-[#C86B82]/40 bg-white/92 dark:bg-[#3B2429]/92 p-5 shadow-lg"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[#E8A8B8]/40 dark:border-[#C86B82]/25 pb-3">
                      <h3 className="text-sm sm:text-base font-bold">{activePreset.docTitle}</h3>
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
                        <span className="block text-[10px] uppercase tracking-wider opacity-60">Live Ink Signature</span>
                        <svg key={`sig-${activePreset.key}`} viewBox="0 0 180 42" className="mt-0.5 h-8 w-36 overflow-visible">
                          <path
                            d={activePreset.svgPath}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="ink-signature-path text-[#7A1E33] dark:text-[#F6D5DC]"
                          />
                        </svg>
                      </div>
                      <span
                        key={`badge-${activePreset.key}`}
                        className="landing-badge-pop inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm"
                      >
                        <CheckCircle2 size={13} />
                        <span>Signed Successfully</span>
                      </span>
                    </div>
                  </div>
                </SpotlightTiltCard>
              </div>
            </div>
          </div>

          {/* Scene B (Scroll-morphed ACT 00 · THE THESIS on Desktop) */}
          <div
            className={`hidden lg:flex flex-col items-center justify-center text-center transition-all duration-500 ${
              showThesis
                ? 'opacity-100 scale-100 translate-y-0'
                : 'opacity-0 scale-95 translate-y-6 pointer-events-none absolute inset-0'
            }`}
          >
            <span className="font-mono text-xs font-bold uppercase tracking-[0.26em] text-[#7A1E33] dark:text-[#E8A8B8]">
              ACT 00 · THE THESIS
            </span>
            <h2 className="mt-4 max-w-4xl text-5xl xl:text-6xl font-extrabold tracking-tight leading-[1.06]">
              LEGAL INFRASTRUCTURE.{' '}
              <span className="bg-gradient-to-r from-[#7A1E33] to-[#C86B82] dark:from-[#F6D5DC] dark:to-[#C86B82] bg-clip-text text-transparent">
                ENGINEERED.
              </span>
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
              15 Handbook Categories · Custom Agreements · OpenAI-Powered INK Drafting · Aadhaar &amp; OTP eSign · Immutable S3 Vault — one continuous lifecycle.
            </p>
            <button
              type="button"
              onClick={onExploreFeatures}
              className="mt-8 inline-flex items-center gap-2 rounded-full liquid-glass-dark px-5 py-2 text-xs font-semibold animate-bounce cursor-pointer"
            >
              <span>Scroll to Act 01 · The INK Core</span>
              <ChevronDown size={14} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
