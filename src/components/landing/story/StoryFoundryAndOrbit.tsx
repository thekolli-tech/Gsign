import React, { useEffect, useState } from 'react';
import { PenTool, Fingerprint, ShieldCheck, FolderLock, ArrowRight, Sparkles } from 'lucide-react';
import { SpotlightTiltCard } from '../MotionPrimitives';
import { useScrollReveal } from '../useScrollReveal';

const FOUNDRY_FRAMES = [
  {
    num: '05',
    tag: 'FRAME 05 · INSTANT CANVAS',
    signal: 'SIGNAL · Drawn & Typed',
    icon: PenTool,
    title: 'Electronic Signature',
    desc: 'Smooth vector ink drawing, stylized typography signatures, or stamp uploads calibrated across multi-page PDFs.',
  },
  {
    num: '06',
    tag: 'FRAME 06 · 2FA IDENTITY',
    signal: 'SIGNAL · OTP & Aadhaar',
    icon: Fingerprint,
    title: 'Aadhaar eSign & Email OTP',
    desc: '6-digit timed verification codes and Indian eSign workflows with automatic IP, device, and timestamp capture.',
  },
  {
    num: '07',
    tag: 'FRAME 07 · CRYPTOGRAPHIC PKI',
    signal: 'SIGNAL · Certificate Trust',
    icon: ShieldCheck,
    title: 'Digital Signature (DSC)',
    desc: 'Hardware-token and certificate-backed signatures with IT Act First Schedule compliance safeguards.',
  },
  {
    num: '08',
    tag: 'FRAME 08 · IMMUTABLE STORAGE',
    signal: 'SIGNAL · SHA-256 Vault',
    icon: FolderLock,
    title: 'Encrypted Document Vault',
    desc: 'Private tenant-isolated S3 storage, SHA-256 document hashing, and verifiable completion certificates.',
  },
];

const ORBIT_TEMPLATES = [
  { num: '01', cat: 'Corporate & IP', name: 'Non-Disclosure Agreement (NDA)', detail: 'Mutual or unilateral confidentiality, exclusions, compelled disclosure notice, and survival clauses.' },
  { num: '02', cat: 'HR & People', name: 'Employment Agreement', detail: 'Designation, probation conditionals, CTC deductions, work-product IP assignment & Section 27 notice.' },
  { num: '03', cat: 'HR & Hiring', name: 'Offer Letter', detail: 'Role summary, conditional background verification, joining checklist & acceptance deadline.' },
  { num: '04', cat: 'HR & Onboarding', name: 'Appointment Letter', detail: 'Employee ID, posting/transfer terms, probation confirmation & asset return upon separation.' },
  { num: '05', cat: 'SaaS & Cloud', name: 'SaaS Subscription Agreement', detail: 'Usage limits, GST billing cycles, uptime SLA %, auto-renewal & post-termination data export.' },
  { num: '06', cat: 'Privacy & DPDP', name: 'Data Processing Agreement (DPA)', detail: 'DPDP Act roles, breach notification hours, subprocessor flow-down & cross-border controls.' },
  { num: '07', cat: 'Partnership', name: 'Partnership Agreement', detail: 'Capital contributions, profit/loss ratio, partner authority thresholds & dissolution distribution.' },
  { num: '08', cat: 'Equity & Board', name: 'Shareholders Agreement', detail: 'Cap table, reserved matters, AoA consistency, ROFR/tag/drag, pre-emption & deadlock resolution.' },
];

export const StoryFoundryAndOrbit: React.FC<{ onRegister: () => void }> = ({ onRegister }) => {
  const foundryReveal = useScrollReveal<HTMLElement>(0.1);
  const orbitReveal = useScrollReveal<HTMLElement>(0.12);
  const [orbitIdx, setOrbitIdx] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setOrbitIdx((prev) => (prev + 1) % ORBIT_TEMPLATES.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, []);

  const activeTemplate = ORBIT_TEMPLATES[orbitIdx];

  return (
    <>
      {/* ACT 02 · THE SIGNING FOUNDRY */}
      <section ref={foundryReveal.ref} id="solutions" className="py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className={`max-w-2xl landing-reveal ${foundryReveal.visible ? 'is-visible' : ''}`}>
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#9E3F55] dark:text-[#E8A8B8]">
              ACT 02 · THE SIGNING FOUNDRY
            </span>
            <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC]">
              Draft. Verify. Sign. Seal.
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FOUNDRY_FRAMES.map((frame, idx) => {
              const Icon = frame.icon;
              return (
                <SpotlightTiltCard
                  key={frame.num}
                  maxTilt={6}
                  style={{ transitionDelay: `${idx * 85}ms` }}
                  className={`group relative overflow-hidden rounded-3xl liquid-glass p-6 flex flex-col justify-between min-h-[250px] landing-reveal ${foundryReveal.visible ? 'is-visible' : ''}`}
                >
                  {/* Watermarked Index */}
                  <span className="pointer-events-none absolute -right-2 -top-4 font-mono text-7xl font-black text-[#C86B82]/12 dark:text-[#E8A8B8]/10 select-none">
                    {frame.num}
                  </span>
                  <div className="relative z-10">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9E3F55] dark:text-[#E8A8B8]">
                      {frame.tag}
                    </span>
                    <div className="mt-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F6D5DC] to-[#E8A8B8] dark:from-[#4A2C33] dark:to-[#3B2429] text-[#7A1E33] dark:text-[#F6D5DC] shadow-sm transition-transform duration-300 group-hover:scale-110">
                      <Icon size={21} />
                    </div>
                    <h3 className="mt-4 text-base font-bold text-[#2B1B1E] dark:text-[#F6D5DC]">
                      {frame.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#2B1B1E]/75 dark:text-[#F6D5DC]/75">
                      {frame.desc}
                    </p>
                  </div>
                  <div className="relative z-10 mt-5 pt-3 border-t border-[#E8A8B8]/40 dark:border-[#C86B82]/20 flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold text-[#7A1E33] dark:text-[#E8A8B8]">
                      {frame.signal}
                    </span>
                    <svg viewBox="0 0 44 14" className="h-3.5 w-11 text-[#C86B82]">
                      <path
                        d="M 1 7 Q 6 1, 11 7 T 21 7 T 31 7 T 43 7"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </SpotlightTiltCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* ACT 03 · THE TEMPLATE ORBITAL DIAL (01/08 - 08/08) */}
      <section ref={orbitReveal.ref} id="templates-orbit" className="py-16 sm:py-22 border-y border-[#E8A8B8]/35 dark:border-[#C86B82]/20 bg-white/35 dark:bg-[#2B1B1E]/40 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className={`grid gap-10 lg:grid-cols-12 lg:items-center landing-reveal ${orbitReveal.visible ? 'is-visible' : ''}`}>
            {/* Left: Interactive Orbital Dial */}
            <div className="lg:col-span-5 flex flex-col items-center">
              <div className="relative flex h-72 w-72 sm:h-80 sm:w-80 items-center justify-center">
                {/* Rotating Outer Dashed Orbit Ring */}
                <div
                  className="absolute inset-4 rounded-full border border-dashed border-[#C86B82]/55 dark:border-[#E8A8B8]/35 transition-transform duration-700 ease-out"
                  style={{ transform: `rotate(${orbitIdx * 45}deg)` }}
                />
                {/* Center Glowing Status Orb */}
                <div className="relative z-10 flex h-36 w-36 flex-col items-center justify-center rounded-full liquid-glass-dark border-2 border-[#C86B82]/60 text-center shadow-2xl p-4">
                  <span className="font-mono text-xs font-bold text-[#9E3F55] dark:text-[#E8A8B8]">
                    {activeTemplate.num} / 08
                  </span>
                  <span className="mt-1 text-[11px] font-bold text-[#2B1B1E] dark:text-[#F6D5DC] leading-tight">
                    {activeTemplate.cat}
                  </span>
                </div>

                {/* 8 Orbiting Nodes */}
                {ORBIT_TEMPLATES.map((tpl, idx) => {
                  const angleDeg = idx * 45 - 90;
                  const rad = (angleDeg * Math.PI) / 180;
                  const radiusPct = 44;
                  const left = 50 + radiusPct * Math.cos(rad);
                  const top = 50 + radiusPct * Math.sin(rad);
                  const isActive = idx === orbitIdx;
                  return (
                    <button
                      key={tpl.num}
                      type="button"
                      onClick={() => setOrbitIdx(idx)}
                      style={{ left: `${left}%`, top: `${top}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full font-mono text-xs font-bold transition-all duration-300 cursor-pointer ${
                        isActive
                          ? 'scale-120 bg-gradient-to-br from-[#C86B82] to-[#9E3F55] text-white shadow-lg ring-4 ring-[#C86B82]/30 z-20'
                          : 'bg-white/90 dark:bg-[#3B2429]/90 border border-[#E8A8B8] dark:border-[#C86B82]/40 text-[#7A1E33] dark:text-[#F6D5DC] hover:scale-110 z-10'
                      }`}
                    >
                      {tpl.num}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Active Structured Template Detail Card */}
            <div className="lg:col-span-7">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#9E3F55] dark:text-[#E8A8B8]">
                ACT 03 · FLAGSHIP TEMPLATES IN ORBIT
              </span>
              <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC]">
                Clause-Mapped Precision Across 94 Types.
              </h2>

              <SpotlightTiltCard maxTilt={4} className="relative mt-6 overflow-hidden rounded-3xl liquid-glass p-6 sm:p-7 shadow-xl">
                <span className="pointer-events-none absolute right-5 top-1 font-mono text-8xl font-black text-[#C86B82]/12 dark:text-[#E8A8B8]/10 select-none">
                  {activeTemplate.num}
                </span>
                <div className="relative z-10">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6D5DC] dark:bg-[#4A2C33] px-3 py-1 font-mono text-[10px] font-bold text-[#7A1E33] dark:text-[#E8A8B8]">
                    <Sparkles size={11} />
                    <span>{activeTemplate.cat}</span>
                  </span>
                  <h3 className="mt-3 text-xl sm:text-2xl font-extrabold text-[#2B1B1E] dark:text-[#F6D5DC]">
                    {activeTemplate.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
                    {activeTemplate.detail}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E8A8B8]/40 dark:border-[#C86B82]/25">
                    <span className="font-mono text-[11px] text-[#7A1E33] dark:text-[#E8A8B8]">
                      Recitals · Definitions · Indemnity · Notices · Jurisdiction
                    </span>
                    <button
                      type="button"
                      onClick={onRegister}
                      className="landing-cta-shine inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-4 py-2 text-xs font-semibold text-white shadow-md cursor-pointer"
                    >
                      <span>Draft This Template</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              </SpotlightTiltCard>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};

export const StoryFinaleCTA: React.FC<{ onRegister: () => void }> = ({ onRegister }) => {
  const { ref, visible } = useScrollReveal<HTMLElement>(0.2);

  return (
    <section ref={ref} className="relative py-20 sm:py-28 overflow-hidden">
      <div className={`mx-auto max-w-4xl px-4 sm:px-6 text-center landing-reveal ${visible ? 'is-visible' : ''}`}>
        <span className="font-mono text-xs font-bold uppercase tracking-[0.26em] text-[#9E3F55] dark:text-[#E8A8B8]">
          ACT 05 · THE NEXT CHAPTER
        </span>
        <h2 className="mt-4 text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC] leading-[1.06]">
          Sign Smarter.{' '}
          <span className="bg-gradient-to-r from-[#9E3F55] to-[#C86B82] dark:from-[#F6D5DC] dark:to-[#C86B82] bg-clip-text text-transparent">
            Close Faster.
          </span>
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-sm sm:text-base text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
          Launch your organization workspace with INK AI, 94 structured agreement types, and Aadhaar/OTP eSign in under 60 seconds.
        </p>
        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={onRegister}
            className="group landing-cta-shine inline-flex h-12 items-center gap-2.5 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-8 text-sm font-bold text-white shadow-xl shadow-[#9E3F55]/30 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-2xl cursor-pointer"
          >
            <span>Start Your Workspace</span>
            <ArrowRight size={16} className="transition-transform duration-200 group-hover:translate-x-1" />
          </button>
        </div>
      </div>
    </section>
  );
};
