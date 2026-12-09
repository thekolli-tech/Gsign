import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  FileWarning,
  FolderLock,
  FolderSearch,
  Layers,
  Lock,
  MessageCircle,
  Moon,
  PenTool,
  ShieldCheck,
  Sparkles,
  Stamp,
  Sun,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { PetalCloudCanvas } from '../landing/PetalCloudCanvas';
import { LandingFooter } from '../landing/LandingFooter';
import {
  AgreementMarquee,
  SakuraOverlay,
  ScrollProgressBar,
  SpotlightTiltCard,
} from '../landing/MotionPrimitives';
import { ThemeLogo } from '../shared/ThemeLogo';
import securityShieldImg from '../../assets/landing_security_shield.jpg';
import {
  ANNUAL_DISCOUNT_LABEL,
  PublicSubscriptionPlan,
  formatInrAmount,
  getPlanBillingBreakdown,
  isCustomEnterprisePlan,
  isPlanPurchasable,
  normalizeSubscriptionPlan,
} from '../../utils/pricing';

const FRICTION_CARDS = [
  {
    icon: FileWarning,
    tag: 'VERSION DRIFT',
    title: 'Recycled Word Files',
    metric: '4.2 hrs lost / draft',
    detail: 'Old DOCX copies carry wrong party names, expired dates & conflicting clauses.',
  },
  {
    icon: Clock,
    tag: 'INBOX DELAYS',
    title: 'Print, Scan & Chase',
    metric: '3–7 day sign delay',
    detail: 'Printing, wet-signing, blurry scans & endless email follow-ups kill momentum.',
  },
  {
    icon: AlertTriangle,
    tag: 'IT ACT & DPDP',
    title: 'Statutory Blindspots',
    metric: 'Zero auto-checks',
    detail: 'Generic tools miss Section 27 rules, stamp-duty obligations & consent clauses.',
  },
  {
    icon: FolderSearch,
    tag: 'AUDIT GAP',
    title: 'Scattered PDFs',
    metric: 'No SHA-256 proof',
    detail: 'Signed contracts live in personal drives without signer IP or completion certificates.',
  },
];

const SOLUTION_STEPS = [
  {
    num: '01',
    icon: Sparkles,
    title: 'Prompt INK AI',
    desc: 'Describe your deal in plain language. INK extracts parties, terms & jurisdiction without guessing missing facts.',
  },
  {
    num: '02',
    icon: Layers,
    title: 'Assemble & Place Fields',
    desc: 'Pick from 94 templates, verify Indian statutory guardrails & drop pixel-exact signature fields.',
  },
  {
    num: '03',
    icon: PenTool,
    title: 'Omnichannel OTP & E-Sign',
    desc: 'Send links over WhatsApp or Email. Signers verify via OTP, drawn ink or WebAuthn biometric.',
  },
  {
    num: '04',
    icon: Stamp,
    title: 'Lock in SHA-256 Vault',
    desc: 'Sealed automatically with a tamper-evident completion certificate & chronological audit log.',
  },
];

const CAPABILITIES = [
  {
    id: 'ai',
    icon: Sparkles,
    label: 'INK AI Drafting',
    badge: 'Zero Hallucination',
    title: 'Plain-language agreement drafting built for Indian law.',
    desc: 'INK flags missing commercial terms cleanly and drafts structured clauses across 15+1 business categories.',
    bullets: ['Missing-fact guardrails', 'Section 27 & IT Act checks', 'Clause rewrite & summarize'],
  },
  {
    id: 'templates',
    icon: Layers,
    label: '94 Legal Templates',
    badge: '15+1 Categories',
    title: 'Battle-tested templates for HR, Sales, Finance & IP.',
    desc: 'Employment, NDAs, MSAs, vendor agreements, leases & board resolutions standardized with dynamic placeholders.',
    bullets: ['Reusable clause library', 'Custom org branding', 'Instant PDF preview'],
  },
  {
    id: 'signing',
    icon: PenTool,
    label: 'Interactive Signing',
    badge: 'OTP & Biometric',
    title: 'Multi-signer sequential or parallel signing without logins.',
    desc: 'Signers review zoomed pages, verify via Email OTP, and sign with drawn ink, monogram or WebAuthn.',
    bullets: ['Multi-signer routing', 'Pixel-exact field placement', 'IP & timestamp capture'],
  },
  {
    id: 'vault',
    icon: FolderLock,
    label: 'SHA-256 Vault',
    badge: 'Tamper-Evident',
    title: 'Company-isolated document vault with instant audit proof.',
    desc: 'Every signed agreement locks with cryptographic hashes, completion certificates & department RBAC.',
    bullets: ['Row-level tenant isolation', 'Chronological audit trail', '1-click court certificate'],
  },
  {
    id: 'ops',
    icon: MessageCircle,
    label: 'WhatsApp & Billing',
    badge: 'Omnichannel Ops',
    title: 'Dispatch via WhatsApp & scale with transparent GST billing.',
    desc: 'Send signing links straight to WhatsApp, manage team seats & track usage in real time.',
    bullets: ['WhatsApp dispatch links', 'Department RBAC roles', '18% GST invoicing'],
  },
];

const CHAPTERS = [
  { id: 'top', num: '01', label: 'Preamble', sculpt: '3D Parchment Scroll' },
  { id: 'problem', num: '02', label: 'Problem', sculpt: '3D Scattered Shards' },
  { id: 'solution', num: '03', label: 'Solution', sculpt: '3D Ink Loom Thread' },
  { id: 'about', num: '04', label: 'Capabilities', sculpt: '3D Orbital Astrolabe' },
  { id: 'pricing', num: '05', label: 'Pricing', sculpt: '3D Tiered Monoliths' },
  { id: 'connect', num: '06', label: 'Execute', sculpt: '3D Imperial Wax Seal' },
];

export const LandingPageView: React.FC = () => {
  const { theme, toggleTheme, setActiveView, setPreselectedPlan } = useApp();
  const isDark = theme === 'dark';

  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [plans, setPlans] = useState<PublicSubscriptionPlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [activeChapter, setActiveChapter] = useState(0);
  const [activeCapIdx, setActiveCapIdx] = useState(0);

  const sectionRefs = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rows = await api.getSubscriptionPlans();
        if (!active) return;
        const normalized = Array.isArray(rows) ? rows.map(normalizeSubscriptionPlan) : [];
        setPlans(normalized);
      } catch {
        if (!active) return;
        setPlans([]);
      } finally {
        if (active) setPlansLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const getScrollProgress = useCallback(() => {
    const secs = sectionRefs.current;
    const probeY = window.scrollY + window.innerHeight * 0.36;
    for (let i = 0; i < 5; i++) {
      const aEl = secs[i];
      const bEl = secs[i + 1];
      if (!aEl || !bEl) continue;
      const a = aEl.offsetTop;
      const b = bEl.offsetTop;
      if (probeY < b) {
        const span = Math.max(1, b - a);
        return i + Math.max(0, Math.min(1, (probeY - a) / span));
      }
    }
    return 5;
  }, []);

  useEffect(() => {
    const mark = () => {
      const n = Math.min(5, Math.max(0, Math.round(getScrollProgress())));
      setActiveChapter((prev) => (prev === n ? prev : n));
    };
    mark();
    window.addEventListener('scroll', mark, { passive: true });
    window.addEventListener('resize', mark, { passive: true });
    return () => {
      window.removeEventListener('scroll', mark);
      window.removeEventListener('resize', mark);
    };
  }, [getScrollProgress]);

  const scrollToChapter = (idx: number) => {
    sectionRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToSectionId = (sectionId: string) => {
    if (sectionId === 'company-about') {
      document.getElementById('company-about')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (sectionId === 'features' || sectionId === 'how-it-works' || sectionId === 'solutions') {
      scrollToChapter(3);
      return;
    }
    const idx = CHAPTERS.findIndex((c) => c.id === sectionId);
    if (idx >= 0) {
      scrollToChapter(idx);
      return;
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const goToRegister = () => {
    setPreselectedPlan(null);
    setActiveView('register_company');
  };

  const handleSelectPlan = (plan: PublicSubscriptionPlan) => {
    if (isCustomEnterprisePlan(plan)) {
      setPreselectedPlan(null);
      setActiveView('contact_sales');
      return;
    }
    if (!isPlanPurchasable(plan)) return;
    setPreselectedPlan({ planId: plan.id, billingCycle });
    setActiveView('register_company');
  };

  const serifStyle: React.CSSProperties = {
    fontFamily: '"Instrument Serif", Georgia, serif',
  };

  const bodyStyle: React.CSSProperties = {
    fontFamily: '"Manrope", "Plus Jakarta Sans", system-ui, sans-serif',
  };

  const activeCap = CAPABILITIES[activeCapIdx];
  const ActiveCapIcon = activeCap.icon;

  return (
    <div
      style={bodyStyle}
      className="relative min-h-screen flex flex-col overflow-x-clip bg-[#fdf5f7] text-[#2b1b1e] dark:bg-[#2b1b1e] dark:text-[#f6d5dc] antialiased transition-colors duration-300"
    >
      <ScrollProgressBar />
      <SakuraOverlay />

      {/* Atmospheric Radial Glow Behind 3D Sculpture */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse at 74% 48%, rgba(158,63,85,0.42), transparent 62%), radial-gradient(circle at 12% 85%, rgba(74,44,51,0.55), transparent 52%)'
            : 'radial-gradient(ellipse at 74% 48%, rgba(246,213,220,0.95), transparent 62%), radial-gradient(circle at 12% 85%, rgba(232,168,184,0.38), transparent 52%)',
        }}
      />

      {/* Live Three.js 3D Morphing Rose-Petal & Gold Sculpture */}
      <PetalCloudCanvas getProgress={getScrollProgress} isDark={isDark} />

      {/* Floating Frosted Glass Navbar */}
      <header className="fixed inset-x-0 top-3 z-40 px-4 sm:px-6">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 rounded-full border border-[#c86b82]/35 dark:border-[#e8a8b8]/20 bg-white/82 dark:bg-[#26161a]/82 px-4 sm:px-6 backdrop-blur-2xl shadow-[0_12px_36px_-12px_rgba(122,30,51,0.22)]">
          <button
            type="button"
            onClick={() => scrollToChapter(0)}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <ThemeLogo alt="GSign" className="h-7 w-7 object-contain" />
            <div className="flex items-baseline gap-1.5">
              <span
                style={serifStyle}
                className="text-2xl leading-none text-[#7a1e33] dark:text-[#e8a8b8]"
              >
                GSign
              </span>
              <span className="hidden sm:inline text-[9px] font-bold uppercase tracking-[0.2em] text-[#9e3f55] dark:text-[#e8a8b8]/70">
                by GENEMAX
              </span>
            </div>
          </button>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-5 text-xs font-semibold">
            {CHAPTERS.slice(1, 4).map((ch, i) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => scrollToChapter(i + 1)}
                className={`cursor-pointer transition-colors ${
                  activeChapter === i + 1
                    ? 'text-[#7a1e33] dark:text-[#e8a8b8] font-bold'
                    : 'text-[#2b1b1e]/75 dark:text-[#f6d5dc]/75 hover:text-[#7a1e33] dark:hover:text-white'
                }`}
              >
                {ch.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => scrollToSectionId('company-about')}
              className="cursor-pointer transition-colors text-[#2b1b1e]/75 dark:text-[#f6d5dc]/75 hover:text-[#7a1e33] dark:hover:text-white"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => scrollToChapter(4)}
              className={`cursor-pointer transition-colors ${
                activeChapter === 4
                  ? 'text-[#7a1e33] dark:text-[#e8a8b8] font-bold'
                  : 'text-[#2b1b1e]/75 dark:text-[#f6d5dc]/75 hover:text-[#7a1e33] dark:hover:text-white'
              }`}
            >
              Pricing
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => toggleTheme(e)}
              aria-label="Toggle Theme"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#c86b82]/35 bg-white/75 dark:bg-[#3b2429]/80 text-[#7a1e33] dark:text-[#e8a8b8] cursor-pointer hover:scale-105 transition-transform"
            >
              {isDark ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('signin')}
              className="hidden sm:inline-block cursor-pointer rounded-full border border-[#c86b82]/35 px-3.5 py-1.5 text-xs font-semibold hover:border-[#7a1e33] dark:hover:border-[#e8a8b8] transition-colors"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={goToRegister}
              className="cursor-pointer rounded-full bg-gradient-to-r from-[#7a1e33] to-[#9e3f55] px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:opacity-95 transition-opacity"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      {/* Live 3D Sculpture Indicator Pill (Bottom-Left on Desktop) */}
      <div className="pointer-events-none fixed bottom-4 left-4 z-30 hidden lg:flex items-center gap-2 rounded-full border border-[#c86b82]/35 dark:border-[#e8a8b8]/20 bg-white/80 dark:bg-[#26161a]/80 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7a1e33] dark:text-[#e8a8b8] backdrop-blur-xl shadow-xs">
        <span className="h-1.5 w-1.5 rounded-full bg-[#9e3f55] dark:bg-[#e8a8b8] animate-pulse" />
        <span>
          {CHAPTERS[activeChapter].num} / 06 · {CHAPTERS[activeChapter].sculpt}
        </span>
      </div>

      {/* Right-Edge Minimal Chapter Rail */}
      <nav
        aria-label="Chapters"
        className="fixed right-2.5 sm:right-4 top-1/2 z-30 -translate-y-1/2 hidden sm:flex flex-col items-end gap-2.5"
      >
        {CHAPTERS.map((ch, idx) => {
          const isCurrent = activeChapter === idx;
          return (
            <button
              key={ch.id}
              type="button"
              aria-label={`${ch.num} ${ch.label}`}
              aria-current={isCurrent ? 'true' : undefined}
              onClick={() => scrollToChapter(idx)}
              className="group flex items-center gap-2 bg-transparent border-0 p-0.5 cursor-pointer"
            >
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider transition-all ${
                  isCurrent
                    ? 'opacity-100 bg-[#7a1e33] text-white dark:bg-[#e8a8b8] dark:text-[#2b1b1e]'
                    : 'opacity-0 group-hover:opacity-90 bg-white/80 dark:bg-[#3b2429]/90'
                }`}
              >
                {ch.label}
              </span>
              <span
                className={`block w-1.5 rounded-full bg-[#7a1e33] dark:bg-[#e8a8b8] transition-all duration-300 ${
                  isCurrent ? 'h-5 opacity-100' : 'h-1.5 opacity-30 group-hover:opacity-75'
                }`}
              />
            </button>
          );
        })}
      </nav>

      <main className="relative z-10 flex-1">
        {/* 01 · Hero / Preamble */}
        <section
          ref={(el) => {
            sectionRefs.current[0] = el;
          }}
          id="top"
          className="min-h-[92svh] flex items-center pt-24 pb-12"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6 rounded-3xl border border-[#c86b82]/40 dark:border-[#e8a8b8]/25 bg-white/82 dark:bg-[#2b1b1e]/82 p-6 sm:p-8 backdrop-blur-2xl shadow-[0_24px_64px_-16px_rgba(122,30,51,0.18)]">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#c86b82]/40 bg-[#fdf5f7]/90 dark:bg-[#3b2429]/90 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#7a1e33] dark:text-[#e8a8b8]">
                  <Sparkles size={12} />
                  <span>01 · Where Words Become Binding</span>
                </div>

                <h1
                  style={serifStyle}
                  className="mt-4 text-[40px] sm:text-[54px] lg:text-[60px] font-normal leading-[0.96] tracking-[-0.015em] text-[#7a1e33] dark:text-[#e8a8b8]"
                >
                  Agreements crafted with <em className="italic">ink</em>, sealed in proof.
                </h1>

                <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#2b1b1e]/85 dark:text-[#f6d5dc]/85">
                  Draft with INK AI across 94 Indian legal templates, place multi-signer fields, and
                  lock every executed contract inside a SHA-256 verified vault.
                </p>

                <div className="mt-5 flex flex-wrap gap-2 text-[11px] font-semibold">
                  {['94 Legal Templates', 'IT Act & DPDP Ready', 'SHA-256 Audit Vault'].map((pill) => (
                    <span
                      key={pill}
                      className="inline-flex items-center gap-1 rounded-full border border-[#c86b82]/30 bg-white/85 dark:bg-[#3b2429]/80 px-3 py-1"
                    >
                      <CheckCircle2 size={12} className="text-[#9e3f55] dark:text-[#e8a8b8]" />
                      <span>{pill}</span>
                    </span>
                  ))}
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={goToRegister}
                    className="cursor-pointer inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#7a1e33] to-[#9e3f55] px-6 py-2.5 text-sm font-bold text-white shadow-md hover:opacity-95 transition-opacity"
                  >
                    <span>Register Your Company</span>
                    <ArrowUpRight size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToChapter(1)}
                    className="cursor-pointer rounded-full border border-[#c86b82]/45 bg-white/80 dark:bg-[#3b2429]/80 px-5 py-2.5 text-sm font-bold hover:border-[#7a1e33] dark:hover:border-[#e8a8b8] transition-colors"
                  >
                    Read Story
                  </button>
                </div>
              </div>

              {/* Framed 3D Agreement Scroll Viewport Card (Zero-blur open center lets 3D shine) */}
              <div className="lg:col-span-6">
                <div className="relative flex min-h-[340px] sm:min-h-[420px] flex-col justify-between rounded-3xl border border-[#c86b82]/35 dark:border-[#e8a8b8]/20 bg-white/15 dark:bg-[#2b1b1e]/15 p-5 shadow-inner">
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#c86b82]/30 bg-white/80 dark:bg-[#2b1b1e]/80 px-3.5 py-2 backdrop-blur-md">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#7a1e33] dark:text-[#e8a8b8]">
                      <FileText size={13} />
                      <span>LIVE CONTRACT · REF GS-2026</span>
                    </span>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      INK AI READY
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#c86b82]/30 bg-white/80 dark:bg-[#2b1b1e]/80 px-3.5 py-2.5 backdrop-blur-md">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                      <Lock size={12} className="text-[#9e3f55] dark:text-[#e8a8b8]" />
                      <span>SHA-256 Tamper-Proof Record</span>
                    </span>
                    <span className="text-[11px] font-bold text-[#9e3f55] dark:text-[#e8a8b8]">
                      94 Types · 15+1 Categories
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 02 · The Friction (2x2 Glass Bento Cards + Framed 3D Shards Window) */}
        <section
          ref={(el) => {
            sectionRefs.current[1] = el;
          }}
          id="problem"
          className="py-16 sm:py-22 flex items-center"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6 space-y-5">
                <div>
                  <span className="inline-block rounded-full border border-rose-400/40 bg-rose-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#9e3f55] dark:text-[#e8a8b8]">
                    02 · What Is the Problem?
                  </span>
                  <h2
                    style={serifStyle}
                    className="mt-2.5 text-[38px] sm:text-[50px] font-normal leading-[0.98] text-[#7a1e33] dark:text-[#e8a8b8]"
                  >
                    Paper habits <em className="italic">scatter</em> your business.
                  </h2>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  {FRICTION_CARDS.map((card) => {
                    const Icon = card.icon;
                    return (
                      <div
                        key={card.title}
                        className="rounded-2xl border border-[#c86b82]/35 dark:border-[#e8a8b8]/20 bg-white/82 dark:bg-[#2b1b1e]/82 p-4 backdrop-blur-xl shadow-sm transition-transform duration-300 hover:-translate-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/12 text-[#9e3f55] dark:text-[#e8a8b8]">
                            <Icon size={16} />
                          </span>
                          <span className="rounded-full bg-[#fdf5f7] dark:bg-[#3b2429] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#9e3f55] dark:text-[#e8a8b8]">
                            {card.metric}
                          </span>
                        </div>
                        <h3 className="mt-3 text-sm font-bold text-[#2b1b1e] dark:text-[#f6d5dc]">
                          {card.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#2b1b1e]/75 dark:text-[#f6d5dc]/80">
                          {card.detail}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative flex min-h-[320px] sm:min-h-[380px] flex-col justify-between rounded-3xl border border-rose-400/35 dark:border-rose-300/20 bg-white/15 dark:bg-[#2b1b1e]/15 p-5 shadow-inner">
                  <div className="flex items-center justify-between rounded-2xl border border-rose-400/30 bg-white/82 dark:bg-[#2b1b1e]/82 px-3.5 py-2 backdrop-blur-md">
                    <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                      LEGACY WORKFLOW FRICTION
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                      02 / SCATTERED SHARDS
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-rose-400/30 bg-white/85 dark:bg-[#2b1b1e]/85 p-3.5 backdrop-blur-md text-xs">
                    <div>
                      <div className="text-[10px] font-bold uppercase opacity-65">Manual Process</div>
                      <div className="font-extrabold text-rose-700 dark:text-rose-300">3–7 Days Avg</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold uppercase opacity-65">With GSign AI</div>
                      <div className="font-extrabold text-emerald-700 dark:text-emerald-300">Under 2 Mins</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 03 · The Architecture (Glass 4-Step Pipeline + Framed 3D Ink Loom Window) */}
        <section
          ref={(el) => {
            sectionRefs.current[2] = el;
          }}
          id="solution"
          className="py-16 sm:py-22 flex items-center"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6 space-y-5">
                <div>
                  <span className="inline-block rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-300">
                    03 · What Is the Solution?
                  </span>
                  <h2
                    style={serifStyle}
                    className="mt-2.5 text-[38px] sm:text-[50px] font-normal leading-[0.98] text-[#7a1e33] dark:text-[#e8a8b8]"
                  >
                    One <em className="italic">sovereign</em> thread from draft to vault.
                  </h2>
                </div>

                <div className="space-y-3">
                  {SOLUTION_STEPS.map((st) => {
                    const Icon = st.icon;
                    return (
                      <div
                        key={st.num}
                        className="flex items-start gap-3.5 rounded-2xl border border-[#c86b82]/35 dark:border-[#e8a8b8]/20 bg-white/82 dark:bg-[#2b1b1e]/82 p-4 backdrop-blur-xl shadow-sm transition-all duration-300 hover:border-[#9e3f55]"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7a1e33] to-[#c86b82] text-white shadow-xs">
                          <Icon size={16} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold tracking-widest text-[#9e3f55] dark:text-[#e8a8b8]">
                              STEP {st.num}
                            </span>
                            <h3 className="text-sm font-bold text-[#2b1b1e] dark:text-[#f6d5dc]">
                              {st.title}
                            </h3>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#2b1b1e]/75 dark:text-[#f6d5dc]/80">
                            {st.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative flex min-h-[340px] sm:min-h-[420px] flex-col justify-between rounded-3xl border border-[#c86b82]/35 dark:border-[#e8a8b8]/20 bg-white/15 dark:bg-[#2b1b1e]/15 p-5 shadow-inner">
                  <div className="flex items-center justify-between rounded-2xl border border-[#c86b82]/30 bg-white/82 dark:bg-[#2b1b1e]/82 px-3.5 py-2 backdrop-blur-md">
                    <span className="text-[11px] font-bold text-[#7a1e33] dark:text-[#e8a8b8]">
                      UNIFIED INK ARCHITECTURE
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                      03 / INK LOOM THREAD
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#c86b82]/30 bg-white/85 dark:bg-[#2b1b1e]/85 px-3.5 py-2.5 backdrop-blur-md text-[11px] font-bold">
                    <span>Prompt → Assemble → OTP Sign → Vault Lock</span>
                    <span className="text-emerald-700 dark:text-emerald-300">100% Verifiable</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 04 · What We Offer (Interactive Capability Switcher + Framed 3D Astrolabe) */}
        <section
          ref={(el) => {
            sectionRefs.current[3] = el;
          }}
          id="about"
          className="py-16 sm:py-22 flex items-center"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6 space-y-5">
                <div>
                  <span className="inline-block rounded-full border border-[#c86b82]/40 bg-[#f6d5dc]/65 dark:bg-[#4a2c33]/75 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#7a1e33] dark:text-[#e8a8b8]">
                    04 · What We Offer (About GSign)
                  </span>
                  <h2
                    style={serifStyle}
                    className="mt-2.5 text-[38px] sm:text-[50px] font-normal leading-[0.98] text-[#7a1e33] dark:text-[#e8a8b8]"
                  >
                    Precision legal craft, <em className="italic">automated</em>.
                  </h2>
                </div>

                <div className="flex flex-wrap gap-2">
                  {CAPABILITIES.map((cap, idx) => {
                    const selected = idx === activeCapIdx;
                    return (
                      <button
                        key={cap.id}
                        type="button"
                        onClick={() => setActiveCapIdx(idx)}
                        className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all ${
                          selected
                            ? 'border-[#7a1e33] bg-[#7a1e33] text-white dark:border-[#e8a8b8] dark:bg-[#e8a8b8] dark:text-[#2b1b1e] shadow-sm'
                            : 'border-[#c86b82]/35 bg-white/80 dark:bg-[#2b1b1e]/80 hover:border-[#7a1e33]'
                        }`}
                      >
                        {cap.label}
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-3xl border border-[#c86b82]/40 dark:border-[#e8a8b8]/25 bg-white/84 dark:bg-[#2b1b1e]/84 p-6 backdrop-blur-2xl shadow-lg">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f6d5dc]/80 dark:bg-[#4a2c33] text-[#7a1e33] dark:text-[#e8a8b8]">
                        <ActiveCapIcon size={18} />
                      </span>
                      <span className="rounded-full border border-[#c86b82]/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#9e3f55] dark:text-[#e8a8b8]">
                        {activeCap.badge}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-[#9e3f55] dark:text-[#e8a8b8]">
                      0{activeCapIdx + 1} / 05
                    </span>
                  </div>

                  <h3 className="mt-4 text-lg font-extrabold text-[#2b1b1e] dark:text-[#f6d5dc]">
                    {activeCap.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#2b1b1e]/75 dark:text-[#f6d5dc]/80">
                    {activeCap.desc}
                  </p>

                  <div className="mt-4 grid gap-2 sm:grid-cols-3">
                    {activeCap.bullets.map((b) => (
                      <div
                        key={b}
                        className="flex items-center gap-1.5 rounded-xl border border-[#e8a8b8]/45 dark:border-[#c86b82]/25 bg-[#fdf5f7]/80 dark:bg-[#3b2429]/75 px-3 py-2 text-[11px] font-semibold"
                      >
                        <Check size={12} className="shrink-0 text-[#9e3f55] dark:text-[#e8a8b8]" />
                        <span>{b}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative flex min-h-[340px] sm:min-h-[400px] flex-col justify-between rounded-3xl border border-[#c86b82]/35 dark:border-[#e8a8b8]/20 bg-white/15 dark:bg-[#2b1b1e]/15 p-5 shadow-inner">
                  <div className="flex items-center justify-between rounded-2xl border border-[#c86b82]/30 bg-white/82 dark:bg-[#2b1b1e]/82 px-3.5 py-2 backdrop-blur-md">
                    <span className="text-[11px] font-bold text-[#7a1e33] dark:text-[#e8a8b8]">
                      GSIGN PLATFORM ENGINE
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                      04 / ORBITAL ASTROLABE
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-2xl border border-[#c86b82]/30 bg-white/85 dark:bg-[#2b1b1e]/85 px-3.5 py-2.5 backdrop-blur-md text-[11px] font-bold">
                    <span>Email OTP · Biometric · WhatsApp</span>
                    <button
                      type="button"
                      onClick={goToRegister}
                      className="cursor-pointer inline-flex items-center gap-1 text-[#7a1e33] dark:text-[#e8a8b8] hover:underline"
                    >
                      <span>Try Live</span>
                      <ArrowRight size={12} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Dual Counter-Scrolling Agreement & Industry Ribbon */}
        <div className="relative z-10 py-4">
          <AgreementMarquee />
        </div>

        {/* About GSign & About Genemax */}
        <section id="company-about" className="py-16 sm:py-22">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 space-y-6">
            <div>
              <span className="inline-block rounded-full border border-[#c86b82]/40 bg-[#f6d5dc]/65 dark:bg-[#4a2c33]/75 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#7a1e33] dark:text-[#e8a8b8]">
                About GSign &amp; Genemax
              </span>
              <h2
                style={serifStyle}
                className="mt-2.5 text-[36px] sm:text-[48px] font-normal leading-[0.98] text-[#7a1e33] dark:text-[#e8a8b8]"
              >
                Built by <em className="italic">Genemax</em>, crafted for binding trust.
              </h2>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* About GSign Card */}
              <div className="lg:col-span-6 rounded-3xl border border-[#c86b82]/40 dark:border-[#e8a8b8]/25 bg-white/84 dark:bg-[#2b1b1e]/84 p-6 sm:p-7 backdrop-blur-2xl shadow-lg flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 rounded-full border border-[#c86b82]/40 bg-[#fdf5f7] dark:bg-[#3b2429] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#7a1e33] dark:text-[#e8a8b8]">
                      <Sparkles size={12} />
                      <span>About GSign</span>
                    </span>
                    <ThemeLogo alt="GSign" className="h-7 w-7 object-contain" />
                  </div>
                  <h3 className="mt-4 text-xl font-extrabold text-[#2b1b1e] dark:text-[#f6d5dc]">
                    Intelligent Agreement Lifecycle &amp; Verified E-Sign
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#2b1b1e]/80 dark:text-[#f6d5dc]/85">
                    GSign unifies AI contract drafting, reusable template libraries, pixel-exact
                    signing fields, and tamper-evident document vaults in one cohesive workspace.
                    Powered by INK AI with Indian statutory guardrails (IT Act, Section 27 &amp;
                    DPDP Act), GSign eliminates manual DOCX chaos from first prompt to signed archive.
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap gap-2 text-[11px] font-semibold">
                  {['94 Legal Templates', 'OTP & Biometric Sign', 'SHA-256 Vault'].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-[#c86b82]/35 bg-[#fdf5f7]/90 dark:bg-[#3b2429]/85 px-3 py-1"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* About Genemax Card */}
              <div className="lg:col-span-6 rounded-3xl border border-[#c86b82]/40 dark:border-[#e8a8b8]/25 bg-white/84 dark:bg-[#2b1b1e]/84 p-6 sm:p-7 backdrop-blur-2xl shadow-lg flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 rounded-full border border-[#c86b82]/40 bg-[#fdf5f7] dark:bg-[#3b2429] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#7a1e33] dark:text-[#e8a8b8]">
                      <Building2 size={12} />
                      <span>About Genemax</span>
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-widest opacity-65">
                      GENEMAX IT SOLUTION PVT. LTD.
                    </span>
                  </div>
                  <h3 className="mt-4 text-xl font-extrabold text-[#2b1b1e] dark:text-[#f6d5dc]">
                    Engineering Sovereign Enterprise Infrastructure
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#2b1b1e]/80 dark:text-[#f6d5dc]/85">
                    Genemax IT Solution Private Limited is the technology and product engineering
                    company behind GSign. We build privacy-first SaaS platforms, AI workflow
                    automation, and resilient multi-tenant cloud architectures—empowering startups
                    and enterprises to execute trusted digital operations with clarity and speed.
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap gap-2 text-[11px] font-semibold">
                  {['Built in India', 'Multi-Tenant Security', 'Dedicated Support'].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-[#c86b82]/35 bg-[#fdf5f7]/90 dark:bg-[#3b2429]/85 px-3 py-1"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 05 · Pricing (Security Shield Card + Full 5-Card Live Showcase) */}
        <section
          ref={(el) => {
            sectionRefs.current[4] = el;
          }}
          id="pricing"
          className="py-16 sm:py-22 flex items-center"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 space-y-6">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
              {/* Left: Security Shield Card */}
              <div className="lg:col-span-5">
                <SpotlightTiltCard
                  maxTilt={5}
                  className="relative overflow-hidden rounded-3xl border border-[#c86b82]/45 bg-gradient-to-br from-[#f6d5dc] via-[#e8a8b8] to-[#c86b82] dark:from-[#3b2429] dark:via-[#4a2c33] dark:to-[#2b1b1e] p-5 text-[#2b1b1e] dark:text-[#f6d5dc] shadow-xl"
                >
                  <div className="grid items-center gap-4 sm:grid-cols-12">
                    <div className="sm:col-span-5">
                      <img
                        src={securityShieldImg}
                        alt="Encrypted Document Vault Security Shield"
                        className="mx-auto h-32 w-32 rounded-2xl object-cover shadow-lg ring-1 ring-[#c86b82]/40"
                      />
                    </div>
                    <div className="space-y-2 sm:col-span-7">
                      <h3 className="text-lg font-extrabold leading-snug">
                        Your Documents Deserve a Secure Home
                      </h3>
                      <ul className="space-y-1 text-xs opacity-85">
                        {['Encrypted Storage', 'Access Controls', 'Audit Trail & History'].map(
                          (item) => (
                            <li key={item} className="flex items-center gap-2">
                              <CheckCircle2
                                size={13}
                                className="shrink-0 text-[#7a1e33] dark:text-[#e8a8b8]"
                              />
                              <span>{item}</span>
                            </li>
                          ),
                        )}
                      </ul>
                    </div>
                  </div>
                </SpotlightTiltCard>
              </div>

              {/* Right: Pricing Header + Monthly/Annual Toggle */}
              <div className="lg:col-span-7 flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-[#c86b82]/35 dark:border-[#e8a8b8]/20 bg-white/80 dark:bg-[#2b1b1e]/80 p-5 sm:p-6 backdrop-blur-2xl">
                <div>
                  <span className="inline-block rounded-full border border-[#c86b82]/40 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#9e3f55] dark:text-[#e8a8b8]">
                    05 · Transparent Pricing
                  </span>
                  <h2
                    style={serifStyle}
                    className="mt-2 text-[34px] sm:text-[44px] font-normal leading-[0.98] text-[#7a1e33] dark:text-[#e8a8b8]"
                  >
                    Simple plans for <em className="italic">every</em> team.
                  </h2>
                </div>

                <div className="inline-flex items-center rounded-full border border-[#c86b82]/40 bg-white/90 dark:bg-[#3b2429] p-1">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('monthly')}
                    className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                      billingCycle === 'monthly'
                        ? 'bg-[#7a1e33] text-white dark:bg-[#e8a8b8] dark:text-[#2b1b1e]'
                        : 'text-[#2b1b1e]/75 dark:text-[#f6d5dc]/75'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('annual')}
                    className={`cursor-pointer inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                      billingCycle === 'annual'
                        ? 'bg-[#7a1e33] text-white dark:bg-[#e8a8b8] dark:text-[#2b1b1e]'
                        : 'text-[#2b1b1e]/75 dark:text-[#f6d5dc]/75'
                    }`}
                  >
                    <span>Annual</span>
                    <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] text-white">
                      {ANNUAL_DISCOUNT_LABEL}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {plansLoading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {[0, 1, 2, 3, 4].map((slot) => (
                  <div
                    key={slot}
                    className="h-64 animate-pulse rounded-3xl border border-[#c86b82]/30 bg-white/70 dark:bg-[#2b1b1e]/70 p-5"
                  />
                ))}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {plans.map((plan, index) => {
                  const isEnterprise = isCustomEnterprisePlan(plan);
                  const isCompleteAi =
                    plan.slug === 'complete_ai' || plan.name.toLowerCase().includes('complete ai');
                  const isPopular = !isEnterprise && index === 1;
                  const purchasable = isPlanPurchasable(plan);
                  const breakdown = getPlanBillingBreakdown(plan, billingCycle);

                  return (
                    <div
                      key={plan.id}
                      className={`relative flex flex-col justify-between rounded-3xl border p-5 backdrop-blur-2xl transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl ${
                        isCompleteAi
                          ? 'border-[#7a1e33] dark:border-[#e8a8b8] bg-white/90 dark:bg-[#3b2429]/90 shadow-lg ring-1 ring-[#9e3f55]/40'
                          : isPopular
                            ? 'border-[#c86b82] bg-white/86 dark:bg-[#2f1d21]/86 shadow-md'
                            : 'border-[#c86b82]/35 dark:border-[#e8a8b8]/20 bg-white/82 dark:bg-[#2b1b1e]/82'
                      }`}
                    >
                      {isCompleteAi ? (
                        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-[#7a1e33] to-[#c86b82] px-3 py-0.5 text-[10px] font-bold text-white shadow-xs whitespace-nowrap">
                          Full INK AI
                        </span>
                      ) : isPopular ? (
                        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-[#9e3f55] px-3 py-0.5 text-[10px] font-bold text-white shadow-xs whitespace-nowrap">
                          Most Popular
                        </span>
                      ) : null}

                      <div>
                        <h3 className="text-sm font-extrabold text-center">{plan.name}</h3>
                        <p className="mt-0.5 text-center text-[11px] opacity-70">
                          {isEnterprise
                            ? 'For large organisations'
                            : isCompleteAi
                              ? 'Unlimited INK AI usage'
                              : isPopular
                                ? 'For growing businesses'
                                : 'Built for teams'}
                        </p>

                        <div className="mt-4 text-center">
                          <span className="text-2xl font-extrabold text-[#7a1e33] dark:text-[#e8a8b8]">
                            {isEnterprise ? 'Custom' : formatInrAmount(breakdown.baseAmount)}
                          </span>
                          {!isEnterprise && (
                            <span className="text-xs opacity-70">
                              {billingCycle === 'annual' ? ' /yr' : ' /mo'}
                            </span>
                          )}
                          {!isEnterprise && (
                            <div className="mt-1 text-[10px] opacity-65">
                              + 18% GST ({formatInrAmount(breakdown.totalAmount)} total)
                            </div>
                          )}
                        </div>

                        <ul className="mt-4 space-y-2 border-t border-[#c86b82]/25 pt-3.5 text-[11px]">
                          {plan.features.slice(0, 3).map((feat) => (
                            <li key={feat} className="flex items-start gap-1.5 leading-snug">
                              <CheckCircle2
                                size={12}
                                className="mt-0.5 shrink-0 text-[#9e3f55] dark:text-[#e8a8b8]"
                              />
                              <span className="opacity-85">{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-5">
                        {isEnterprise ? (
                          <button
                            type="button"
                            onClick={() => setActiveView('contact_sales')}
                            className="h-9 w-full cursor-pointer rounded-full border border-[#c86b82]/50 bg-white/85 dark:bg-[#3b2429] text-xs font-bold hover:border-[#7a1e33]"
                          >
                            Contact Sales
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!purchasable}
                            onClick={() => handleSelectPlan(plan)}
                            className={`h-9 w-full cursor-pointer rounded-full text-xs font-bold text-white transition-opacity disabled:opacity-50 ${
                              isCompleteAi
                                ? 'bg-gradient-to-r from-[#7a1e33] to-[#c86b82] hover:opacity-95'
                                : 'bg-[#7a1e33] hover:bg-[#9e3f55]'
                            }`}
                          >
                            Get Started
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 06 · Execution & Connect */}
        <section
          ref={(el) => {
            sectionRefs.current[5] = el;
          }}
          id="connect"
          className="py-16 sm:py-22 flex items-center"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6 rounded-3xl border border-[#c86b82]/40 dark:border-[#e8a8b8]/25 bg-white/84 dark:bg-[#2b1b1e]/84 p-6 sm:p-8 backdrop-blur-2xl shadow-xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck size={12} />
                  <span>06 · Execution &amp; Notices</span>
                </div>

                <h2
                  style={serifStyle}
                  className="mt-4 text-[38px] sm:text-[50px] font-normal leading-[0.98] text-[#7a1e33] dark:text-[#e8a8b8]"
                >
                  Your signature <em className="italic">completes</em> the story.
                </h2>

                <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#2b1b1e]/80 dark:text-[#f6d5dc]/85">
                  Launch your workspace, invite your team, and execute your first binding agreement in
                  minutes.
                </p>

                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={goToRegister}
                    className="cursor-pointer inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#7a1e33] to-[#9e3f55] px-6 py-2.5 text-sm font-bold text-white shadow-md hover:opacity-95 transition-opacity"
                  >
                    <span>Register Your Company</span>
                    <ArrowRight size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('contact_sales')}
                    className="cursor-pointer rounded-full border border-[#c86b82]/45 bg-white/80 dark:bg-[#3b2429]/80 px-5 py-2.5 text-sm font-bold hover:border-[#7a1e33] dark:hover:border-[#e8a8b8] transition-colors"
                  >
                    Contact Sales
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative flex min-h-[320px] sm:min-h-[380px] flex-col justify-between rounded-3xl border border-[#c86b82]/35 dark:border-[#e8a8b8]/20 bg-white/15 dark:bg-[#2b1b1e]/15 p-5 shadow-inner">
                  <div className="flex items-center justify-between rounded-2xl border border-[#c86b82]/30 bg-white/82 dark:bg-[#2b1b1e]/82 px-3.5 py-2 backdrop-blur-md">
                    <span className="text-[11px] font-bold text-[#7a1e33] dark:text-[#e8a8b8]">
                      DIGITAL EXECUTION &amp; SEAL
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                      06 / IMPERIAL WAX SEAL
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-white/85 dark:bg-[#2b1b1e]/85 px-3.5 py-2.5 backdrop-blur-md text-[11px] font-bold">
                    <span className="text-emerald-700 dark:text-emerald-300">
                      Ready to execute · Legally Binding e-Sign
                    </span>
                    <Stamp size={14} className="text-[#9e3f55] dark:text-[#e8a8b8]" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Full GSign CTA Banner & Multi-Column Footer */}
      <div className="relative z-10">
        <LandingFooter
          onScrollToSection={scrollToSectionId}
          onNavigate={(view) => {
            if (view === 'register_company') setPreselectedPlan(null);
            setActiveView(view);
          }}
        />
      </div>
    </div>
  );
};
