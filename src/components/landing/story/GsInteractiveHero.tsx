import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Play, ShieldCheck, Sparkles, Lock, Stamp } from 'lucide-react';
import { SpotlightTiltCard } from '../MotionPrimitives';

interface GsInteractiveHeroProps {
  onRegister: () => void;
  onAbout: () => void;
}

const ROLE_LENSES = [
  {
    key: 'founders',
    label: 'Founders',
    pitch: 'Close investor SHAs, NDAs & customer SaaS deals in minutes instead of waiting weeks for manual redlines.',
  },
  {
    key: 'hr',
    label: 'HR Teams',
    pitch: 'Generate Offer Letters, Appointment Letters & Employment Agreements with probation, CTC & IP clauses mapped automatically.',
  },
  {
    key: 'legal',
    label: 'Legal Counsel',
    pitch: 'Enforce IT Act First Schedule checks, state stamp-duty notices, and DPDP 2023 safeguards across 94 structured templates.',
  },
  {
    key: 'sales',
    label: 'SaaS & Sales',
    pitch: 'Dispatch contracts via Email OTP or WhatsApp and track real-time multi-party signing order from one glass workspace.',
  },
];

const HERO_CONTRACTS = [
  {
    key: 'employment',
    label: 'Employment',
    prompt: '“Draft an Employment Agreement for Senior Engineer in Bengaluru with 6-month probation and IP assignment.”',
    docTitle: 'Employment Agreement',
    clauses: ['Cl. 3 · 6-Month Probation & Confirmation', 'Cl. 6 · Work-Product IP Assignment', 'Cl. 8 · 60-Day Notice & Sec. 27 Review'],
    signer: 'Signo',
    svgPath: 'M 8 34 C 18 10, 32 8, 34 26 C 36 42, 48 14, 58 22 C 64 26, 68 18, 76 24 C 84 30, 96 16, 118 22 C 132 26, 146 19, 162 24',
    hash: '9f4a8c12e7b0...31d4',
  },
  {
    key: 'nda',
    label: 'Mutual NDA',
    prompt: '“Create a Mutual NDA with a 3-year confidentiality survival period and 15-day return of records.”',
    docTitle: 'Mutual Non-Disclosure Agreement',
    clauses: ['Cl. 2 · Bilateral Confidentiality Scope', 'Cl. 4 · Exclusions & Compelled Notice', 'Cl. 7 · 3-Year Survival & 15-Day Return'],
    signer: 'Aarav Mehta',
    svgPath: 'M 6 32 L 24 10 L 34 32 M 12 24 L 30 24 M 44 26 C 52 14, 62 34, 74 20 C 82 12, 92 32, 108 20 C 122 10, 138 30, 164 18',
    hash: '4c81d903a2fe...78b1',
  },
  {
    key: 'saas',
    label: 'SaaS Contract',
    prompt: '“Generate a SaaS Subscription Agreement with 99.95% uptime SLA, GST billing & 30-day data export.”',
    docTitle: 'SaaS Subscription Agreement',
    clauses: ['Cl. 4 · Annual Fees, GST & Renewal', 'Cl. 5 · 99.95% SLA & Priority Support', 'Cl. 7 · 30-Day Post-Term Data Export'],
    signer: 'Priya Nair',
    svgPath: 'M 10 34 L 14 10 C 28 8, 34 22, 14 23 M 38 26 C 46 14, 58 32, 70 18 C 80 30, 96 14, 114 26 C 128 16, 144 28, 166 20',
    hash: '7e29b551c09a...54e8',
  },
];

export const GsInteractiveHero: React.FC<GsInteractiveHeroProps> = ({ onRegister, onAbout }) => {
  const [roleIdx, setRoleIdx] = useState(0);
  const [contractIdx, setContractIdx] = useState(0);
  const [typedLength, setTypedLength] = useState(HERO_CONTRACTS[0].prompt.length);
  const [signedStamp, setSignedStamp] = useState(true);
  const [mouseOffset, setMouseOffset] = useState({ x: 0, y: 0 });

  const activeContract = HERO_CONTRACTS[contractIdx];
  const activeRole = ROLE_LENSES[roleIdx];

  useEffect(() => {
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const full = activeContract.prompt.length;
    if (reduced) {
      setTypedLength(full);
      setSignedStamp(true);
      return;
    }
    setTypedLength(0);
    setSignedStamp(false);
    const typeTimer = window.setInterval(() => {
      setTypedLength((prev) => {
        if (prev >= full) {
          window.clearInterval(typeTimer);
          return full;
        }
        return prev + 3;
      });
    }, 18);
    const stampTimer = window.setTimeout(() => setSignedStamp(true), 650);
    return () => {
      window.clearInterval(typeTimer);
      window.clearTimeout(stampTimer);
    };
  }, [activeContract.key, activeContract.prompt.length]);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMouseOffset({
      x: ((e.clientX - rect.left) / rect.width - 0.5) * 26,
      y: ((e.clientY - rect.top) / rect.height - 0.5) * 20,
    });
  };

  return (
    <section
      id="top"
      onMouseMove={handleMouseMove}
      className="relative overflow-hidden bg-gradient-to-br from-[#FDF5F7] via-[#F6D5DC] to-[#E8A8B8] dark:from-[#2B1B1E] dark:via-[#3B2429] dark:to-[#4A2C33] text-[#2B1B1E] dark:text-[#F6D5DC] border-b border-[#E8A8B8]/50 dark:border-[#C86B82]/25"
    >
      {/* Mouse-parallax Liquid Glass ambient orbs */}
      <div
        className="pointer-events-none absolute -top-28 -left-24 h-96 w-96 rounded-full bg-[#C86B82]/30 dark:bg-[#C86B82]/25 blur-3xl transition-transform duration-300 ease-out"
        style={{ transform: `translate3d(${mouseOffset.x}px, ${mouseOffset.y}px, 0)` }}
      />
      <div
        className="pointer-events-none absolute -bottom-28 right-0 h-[440px] w-[440px] rounded-full bg-[#9E3F55]/20 dark:bg-[#9E3F55]/30 blur-3xl transition-transform duration-300 ease-out"
        style={{ transform: `translate3d(${-mouseOffset.x * 1.2}px, ${-mouseOffset.y * 1.2}px, 0)` }}
      />

      <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-18 lg:px-8 lg:py-22">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          {/* Left Column: Editorial Story + Role Switcher */}
          <div className="text-center lg:col-span-6 lg:text-left">
            <div className="inline-flex items-center gap-2 rounded-full liquid-glass-dark px-3.5 py-1 text-xs font-semibold landing-hero-in">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#9E3F55] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#9E3F55] dark:bg-[#E8A8B8]" />
              </span>
              <Sparkles size={13} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
              <span>INK AI · 94 Agreement Types · Aadhaar &amp; OTP eSign</span>
            </div>

            <h1
              className="mt-5 text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-5xl lg:text-[56px] landing-hero-in"
              style={{ animationDelay: '80ms' }}
            >
              Where Words Become{' '}
              <span className="bg-gradient-to-r from-[#7A1E33] to-[#C86B82] dark:from-[#F6D5DC] dark:to-[#C86B82] bg-clip-text text-transparent">
                Binding.
              </span>
            </h1>

            <p
              className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85 sm:text-base lg:mx-0 landing-hero-in"
              style={{ animationDelay: '150ms' }}
            >
              GSign unifies conversational AI drafting, clause-mapped Indian legal templates, multi-party e-signatures, and an encrypted SHA-256 vault into one Liquid Glass workspace.
            </p>

            {/* Interactive Audience Role Lens */}
            <div
              className="mt-6 rounded-2xl border border-[#C86B82]/35 bg-white/60 dark:bg-[#2B1B1E]/55 backdrop-blur-xl p-3.5 text-left shadow-sm landing-hero-in"
              style={{ animationDelay: '220ms' }}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#9E3F55] dark:text-[#E8A8B8] mr-1">
                  Built for:
                </span>
                {ROLE_LENSES.map((r, idx) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setRoleIdx(idx)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-all cursor-pointer ${
                      idx === roleIdx
                        ? 'bg-[#9E3F55] text-white shadow-xs'
                        : 'bg-white/75 dark:bg-[#3B2429]/75 text-[#2B1B1E]/75 dark:text-[#F6D5DC]/75 hover:bg-white'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
                {activeRole.pitch}
              </p>
            </div>

            <div
              className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start landing-hero-in"
              style={{ animationDelay: '290ms' }}
            >
              <button
                type="button"
                onClick={onRegister}
                className="group landing-cta-shine inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-6 text-sm font-semibold text-white shadow-lg shadow-[#9E3F55]/30 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl sm:w-auto cursor-pointer"
              >
                <span>Start Free with INK AI</span>
                <ArrowRight size={15} className="transition-transform duration-200 group-hover:translate-x-1" />
              </button>
              <button
                type="button"
                onClick={onAbout}
                className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-full liquid-glass-dark px-6 text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/90 dark:hover:bg-[#4A2C33] sm:w-auto cursor-pointer"
              >
                <span>How GSign Works</span>
                <Play size={13} className="fill-current text-[#9E3F55] dark:text-[#E8A8B8]" />
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-[11px] font-semibold text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80 lg:justify-start">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
                IT Act, 2000 Safeguards
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock size={14} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
                Tenant-Isolated S3 Vault
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Stamp size={14} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
                SHA-256 Audit Certificates
              </span>
            </div>
          </div>

          {/* Right Column: Layered 3D "Living Contract" Card */}
          <div className="lg:col-span-6 landing-hero-in" style={{ animationDelay: '160ms' }}>
            <div className="relative mx-auto max-w-xl">
              {/* Background stacked paper depth sheets */}
              <div className="pointer-events-none absolute -inset-2 translate-x-3 translate-y-3 rotate-2 rounded-3xl border border-[#C86B82]/30 bg-white/40 dark:bg-[#3B2429]/40 backdrop-blur-md" />
              <div className="pointer-events-none absolute -inset-1 -translate-x-2 translate-y-2 -rotate-1 rounded-3xl border border-[#C86B82]/35 bg-white/55 dark:bg-[#4A2C33]/45 backdrop-blur-md" />

              <SpotlightTiltCard
                maxTilt={5}
                className="relative overflow-hidden rounded-3xl liquid-glass-dark p-5 sm:p-6 shadow-2xl landing-float"
              >
                <div className="relative z-10 mb-3.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 dark:bg-[#2B1B1E]/90 px-3 py-1 text-[11px] font-semibold text-[#7A1E33] dark:text-[#F6D5DC] shadow-xs">
                    <Sparkles size={12} />
                    <span>INK Live Drafting</span>
                  </span>
                  <div className="flex items-center gap-1">
                    {HERO_CONTRACTS.map((c, idx) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setContractIdx(idx)}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-all cursor-pointer ${
                          idx === contractIdx
                            ? 'bg-[#9E3F55] text-white shadow-xs scale-105'
                            : 'bg-white/65 dark:bg-[#2B1B1E]/65 text-[#2B1B1E]/75 dark:text-[#F6D5DC]/75 hover:bg-white'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Prompt Strip */}
                <div className="relative z-10 min-h-[54px] rounded-2xl border border-[#C86B82]/40 bg-white/85 dark:bg-[#2B1B1E]/80 px-4 py-2.5 text-xs sm:text-sm font-medium shadow-xs">
                  <span>{activeContract.prompt.slice(0, typedLength)}</span>
                  {typedLength < activeContract.prompt.length && (
                    <span className="ml-0.5 inline-block h-3.5 w-[2px] animate-pulse bg-[#9E3F55] align-middle" />
                  )}
                </div>

                {/* Live Document Sheet */}
                <div className="relative z-10 mt-4 rounded-2xl border border-[#C86B82]/40 bg-white/95 dark:bg-[#3B2429]/95 p-5 shadow-lg">
                  <div className="flex items-center justify-between gap-2 border-b border-[#E8A8B8]/40 dark:border-[#C86B82]/25 pb-3">
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold">{activeContract.docTitle}</h3>
                      <span className="font-mono text-[10px] text-[#9E3F55] dark:text-[#E8A8B8]">
                        SHA-256: {activeContract.hash}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSignedStamp((prev) => !prev)}
                      className="rounded-full bg-[#F6D5DC] dark:bg-[#4A2C33] px-2.5 py-1 text-[10px] font-bold text-[#7A1E33] dark:text-[#E8A8B8] hover:scale-105 transition-transform cursor-pointer"
                    >
                      {signedStamp ? 'Replay Signature ↻' : 'Sign & Seal'}
                    </button>
                  </div>

                  {/* Real Clause Chips */}
                  <div className="mt-3.5 space-y-2">
                    {activeContract.clauses.map((cl, i) => (
                      <div
                        key={cl}
                        className="flex items-center justify-between rounded-xl bg-[#FDF5F7] dark:bg-[#2B1B1E]/70 px-3 py-2 text-[11px] font-medium border border-[#E8A8B8]/45 dark:border-[#C86B82]/25"
                        style={{ transitionDelay: `${i * 70}ms` }}
                      >
                        <span>{cl}</span>
                        <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />
                      </div>
                    ))}
                  </div>

                  {/* Live Signature & Seal Row */}
                  <div className="mt-4 flex items-center justify-between gap-3 pt-2 border-t border-[#E8A8B8]/30 dark:border-[#C86B82]/20">
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider opacity-60">
                        Authorised Ink Signature
                      </span>
                      {signedStamp ? (
                        <svg key={`sig-${activeContract.key}-${signedStamp}`} viewBox="0 0 180 42" className="mt-0.5 h-8 w-36 overflow-visible">
                          <path
                            d={activeContract.svgPath}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="ink-signature-path text-[#7A1E33] dark:text-[#F6D5DC]"
                          />
                        </svg>
                      ) : (
                        <div className="mt-1 h-7 w-36 border-b border-dashed border-[#C86B82]/60 text-[11px] italic opacity-50 flex items-center">
                          Awaiting signature...
                        </div>
                      )}
                    </div>
                    {signedStamp && (
                      <span className="landing-badge-pop inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm">
                        <CheckCircle2 size={13} />
                        <span>Sealed &amp; Verified</span>
                      </span>
                    )}
                  </div>
                </div>
              </SpotlightTiltCard>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
