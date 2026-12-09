import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { PetalCloudCanvas } from '../landing/PetalCloudCanvas';
import {
  PublicSubscriptionPlan,
  formatInrAmount,
  getPlanBillingBreakdown,
  isCustomEnterprisePlan,
  isPlanPurchasable,
  normalizeSubscriptionPlan,
} from '../../utils/pricing';

const FRICTION_ITEMS: Array<{ title: string; tag: string; detail: string }> = [
  {
    title: 'Word & PDF drift',
    tag: 'VERSION CHAOS',
    detail: 'Recycled DOCX templates ship stale names, broken dates & conflicting clauses.',
  },
  {
    title: 'Print-scan bottlenecks',
    tag: 'DAYS LOST',
    detail: 'Downloading, printing, pen-signing, scanning & chasing across inboxes stalls deals.',
  },
  {
    title: 'Compliance blind spots',
    tag: 'IT ACT & DPDP',
    detail: 'Generic tools miss Section 27 rules, state stamp-duty checks & First Schedule limits.',
  },
  {
    title: 'Zero tamper proof',
    tag: 'AUDIT GAP',
    detail: 'Scattered drives hold no cryptographic SHA-256 hash, signer IP or timestamp proof.',
  },
];

const ARCHITECTURE_STEPS: Array<{ num: string; title: string; detail: string }> = [
  {
    num: '01',
    title: 'Prompt INK AI',
    detail: 'Describe your agreement in plain language—INK parses parties, terms & jurisdiction.',
  },
  {
    num: '02',
    title: 'Guardrailed assembly',
    detail: 'Attach reusable clause blocks, place multi-signer fields & verify Indian statutory rules.',
  },
  {
    num: '03',
    title: 'Omnichannel OTP & sign',
    detail: 'Dispatch via Email or WhatsApp; signers verify via OTP, drawn ink or WebAuthn biometric.',
  },
  {
    num: '04',
    title: 'Immutable SHA-256 vault',
    detail: 'Every executed record locks with a completion certificate & full chronological audit trail.',
  },
];

const CAPABILITY_ITEMS: Array<{ title: string; metric: string; detail: string }> = [
  {
    title: '94 agreement templates',
    metric: '15+1 CATEGORIES',
    detail: 'Employment, NDAs, MSAs, leases, vendor contracts & board resolutions ready in seconds.',
  },
  {
    title: 'INK AI drafting engine',
    metric: 'ZERO HALLUCINATION',
    detail: 'Missing commercial values are flagged explicitly instead of guessed.',
  },
  {
    title: 'Interactive field studio',
    metric: 'PIXEL-EXACT',
    detail: 'Signatures, initials, stamps, dates & checkboxes placed across multi-page PDFs.',
  },
  {
    title: 'Multi-modal verification',
    metric: 'OTP · BIOMETRIC',
    detail: 'Verified signer identity, IP logging, consent records & completion certificates.',
  },
  {
    title: 'Tenant-isolated vault',
    metric: 'SHA-256 · RBAC',
    detail: 'Row-level company isolation, department permissions & GST-ready billing.',
  },
];

const FALLBACK_PLANS: Array<{
  id: string;
  name: string;
  slug: string;
  monthly: number;
  note: string;
}> = [
  { id: 'starter', name: 'Starter', slug: 'starter', monthly: 499, note: '25 docs/mo · 5 AI agreements' },
  { id: 'business', name: 'Business', slug: 'business', monthly: 1499, note: 'Most popular · 100 docs/mo' },
  { id: 'professional', name: 'Professional', slug: 'professional', monthly: 2999, note: '300 docs/mo · 50 AI agreements' },
  { id: 'complete_ai', name: 'Complete AI', slug: 'complete_ai', monthly: 5999, note: 'Unlimited INK AI drafting' },
  { id: 'enterprise', name: 'Enterprise', slug: 'enterprise', monthly: 0, note: 'Custom domain · Dedicated SLA' },
];

const CHAPTER_LABELS = ['Preamble', 'Friction', 'Architecture', 'Capabilities', 'Fees', 'Execution'];

export const LandingPageView: React.FC = () => {
  const { theme, toggleTheme, setActiveView, setPreselectedPlan } = useApp();
  const isDark = theme === 'dark';

  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [plans, setPlans] = useState<PublicSubscriptionPlan[]>([]);
  const [activeChapter, setActiveChapter] = useState(0);

  const sectionRefs = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rows = await api.getSubscriptionPlans();
        if (!active) return;
        const normalized = Array.isArray(rows) ? rows.map(normalizeSubscriptionPlan) : [];
        if (normalized.length > 0) setPlans(normalized);
      } catch {
        // Fallback summary renders seamlessly
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const getScrollProgress = useCallback(() => {
    const secs = sectionRefs.current;
    const y = window.scrollY;
    for (let i = 0; i < 5; i++) {
      const aEl = secs[i];
      const bEl = secs[i + 1];
      if (!aEl || !bEl) continue;
      const a = aEl.offsetTop;
      const b = bEl.offsetTop;
      if (y < b) {
        const span = Math.max(1, b - a);
        return i + Math.max(0, Math.min(1, ((y - a) / span - 0.08) / 0.84));
      }
    }
    return 5;
  }, []);

  useEffect(() => {
    const mark = () => {
      const n = Math.round(getScrollProgress());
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

  const padNum = (n: number) => String(n + 1).padStart(2, '0');

  return (
    <div
      style={bodyStyle}
      className="relative min-h-screen overflow-x-clip bg-[#fdf5f7] text-[#2b1b1e] dark:bg-[#2b1b1e] dark:text-[#f6d5dc] antialiased transition-colors duration-300"
    >
      {/* Fixed Dual-Tone Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse at 73% 48%, rgba(158,63,85,0.34), transparent 58%), radial-gradient(circle at 15% 85%, rgba(74,44,51,0.55), transparent 50%)'
            : 'radial-gradient(ellipse at 73% 48%, rgba(246,213,220,0.95), transparent 60%), radial-gradient(circle at 15% 85%, rgba(232,168,184,0.35), transparent 50%)',
        }}
      />

      {/* 3D WebGL Rose-Petal & Champagne-Gold Sculpture Canvas */}
      <PetalCloudCanvas getProgress={getScrollProgress} isDark={isDark} />

      {/* Top Editorial Folio Header */}
      <header className="fixed inset-x-0 top-0 z-30 flex items-center justify-between px-[6vw] py-4 backdrop-blur-[2px]">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => scrollToChapter(0)}
            style={serifStyle}
            className="cursor-pointer text-[30px] font-normal leading-none tracking-tight text-[#7a1e33] dark:text-[#e8a8b8]"
          >
            GSIGN
          </button>
          <span className="hidden lg:inline-block border-l border-[#c86b82]/35 pl-4 text-[10px] font-semibold uppercase tracking-[0.22em] opacity-70">
            Folio {padNum(activeChapter)} / 06 · {CHAPTER_LABELS[activeChapter]}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => toggleTheme(e)}
            className="cursor-pointer rounded-full border border-[#c86b82]/40 px-4 py-1.5 text-[12px] font-bold uppercase tracking-wider text-[#2b1b1e] dark:text-[#f6d5dc] hover:border-[#7a1e33] dark:hover:border-[#e8a8b8] transition-colors"
          >
            {isDark ? 'Light' : 'Dark'}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('signin')}
            className="hidden sm:inline-block cursor-pointer rounded-full border border-[#c86b82]/40 px-4 py-1.5 text-[12px] font-bold uppercase tracking-wider text-[#2b1b1e] dark:text-[#f6d5dc] hover:border-[#7a1e33] dark:hover:border-[#e8a8b8] transition-colors"
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={goToRegister}
            className="cursor-pointer rounded-full border border-[#7a1e33] bg-[#7a1e33] px-4 py-1.5 text-[12px] font-bold uppercase tracking-wider text-[#fdf5f7] dark:border-[#e8a8b8] dark:bg-[#e8a8b8] dark:text-[#2b1b1e] transition-opacity hover:opacity-90"
          >
            Register
          </button>
        </div>
      </header>

      {/* Right-Edge Minimal Chapter Rail */}
      <nav
        aria-label="Agreement Folios"
        className="fixed right-2.5 sm:right-4 top-1/2 z-30 -translate-y-1/2 flex flex-col items-end gap-2"
      >
        {CHAPTER_LABELS.map((label, idx) => {
          const isCurrent = activeChapter === idx;
          return (
            <button
              key={label}
              type="button"
              aria-label={`Folio ${idx + 1}: ${label}`}
              aria-current={isCurrent ? 'true' : undefined}
              onClick={() => scrollToChapter(idx)}
              className="group flex items-center gap-2 bg-transparent border-0 p-0.5 cursor-pointer"
            >
              <span
                className={`hidden md:inline text-[10px] font-semibold uppercase tracking-[0.18em] transition-opacity duration-200 ${
                  isCurrent
                    ? 'opacity-90 text-[#7a1e33] dark:text-[#e8a8b8]'
                    : 'opacity-0 group-hover:opacity-75'
                }`}
              >
                {label}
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

      {/* 6 Architectural Editorial Chapters */}
      <main className="relative z-10">
        {/* Folio 01: Preamble */}
        <section
          ref={(el) => {
            sectionRefs.current[0] = el;
          }}
          id="top"
          className="min-h-[100svh] flex items-end md:items-center px-[7vw] md:px-[6vw] pt-[42vh] pb-10 md:py-[90px]"
        >
          <div className="w-full md:w-[min(540px,46vw)]">
            <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.24em] text-[#9e3f55] dark:text-[#e8a8b8]/85">
              01 · Preamble — Where Words Become Binding
            </div>
            <h1
              style={serifStyle}
              className="text-[46px] sm:text-[clamp(48px,6.1vw,94px)] font-normal leading-[0.95] tracking-[-0.015em] text-[#7a1e33] dark:text-[#e8a8b8] mb-5"
            >
              Agreements crafted with <em className="italic">ink</em>, sealed in proof.
            </h1>
            <p className="mb-7 max-w-[44ch] text-[15px] sm:text-[16px] leading-relaxed opacity-85">
              Draft with INK AI across 94 Indian legal templates, place multi-signer fields, and
              lock every executed contract inside a SHA-256 verified vault.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={goToRegister}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-[#7a1e33] bg-[#7a1e33] px-5 py-2.5 text-[14px] font-bold text-[#fdf5f7] dark:border-[#e8a8b8] dark:bg-[#e8a8b8] dark:text-[#2b1b1e] transition-opacity hover:opacity-90"
              >
                <span>Register company</span>
                <ArrowUpRight size={15} />
              </button>
              <button
                type="button"
                onClick={() => scrollToChapter(1)}
                className="cursor-pointer rounded-full border border-[#c86b82]/40 px-5 py-2.5 text-[14px] font-bold hover:border-[#7a1e33] dark:hover:border-[#e8a8b8] transition-colors"
              >
                Read the story
              </button>
            </div>
          </div>
        </section>

        {/* Folio 02: The Friction */}
        <section
          ref={(el) => {
            sectionRefs.current[1] = el;
          }}
          id="problem"
          className="min-h-[100svh] flex items-end md:items-center px-[7vw] md:px-[6vw] pt-[42vh] pb-10 md:py-[90px]"
        >
          <div className="w-full md:w-[min(540px,46vw)]">
            <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.24em] text-[#9e3f55] dark:text-[#e8a8b8]/85">
              02 · The Friction
            </div>
            <h2
              style={serifStyle}
              className="text-[38px] sm:text-[clamp(40px,4.8vw,72px)] font-normal leading-[0.98] tracking-[-0.015em] text-[#7a1e33] dark:text-[#e8a8b8] mb-5"
            >
              Broken files <em className="italic">scatter</em> your deal flow.
            </h2>
            <ul className="list-none">
              {FRICTION_ITEMS.map((item) => (
                <li
                  key={item.title}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3.5 border-t border-[#c86b82]/35 py-2.5 sm:py-3"
                >
                  <div>
                    <b style={serifStyle} className="block text-[19px] sm:text-[23px] font-normal leading-[1.12]">
                      {item.title}
                    </b>
                    <span className="mt-1 inline-block text-[10px] font-bold tracking-[0.18em] text-[#9e3f55] dark:text-[#e8a8b8]/80">
                      {item.tag}
                    </span>
                  </div>
                  <span className="text-[13px] sm:text-[14px] leading-relaxed opacity-85">{item.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Folio 03: The Architecture */}
        <section
          ref={(el) => {
            sectionRefs.current[2] = el;
          }}
          id="solution"
          className="min-h-[100svh] flex items-end md:items-center px-[7vw] md:px-[6vw] pt-[42vh] pb-10 md:py-[90px]"
        >
          <div className="w-full md:w-[min(540px,46vw)]">
            <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.24em] text-[#9e3f55] dark:text-[#e8a8b8]/85">
              03 · The Architecture
            </div>
            <h2
              style={serifStyle}
              className="text-[38px] sm:text-[clamp(40px,4.8vw,72px)] font-normal leading-[0.98] tracking-[-0.015em] text-[#7a1e33] dark:text-[#e8a8b8] mb-5"
            >
              One <em className="italic">sovereign</em> thread from prompt to vault.
            </h2>
            <ul className="list-none">
              {ARCHITECTURE_STEPS.map((st) => (
                <li
                  key={st.num}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3.5 border-t border-[#c86b82]/35 py-2.5 sm:py-3"
                >
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-[11px] font-bold tracking-widest text-[#9e3f55] dark:text-[#e8a8b8]">
                      {st.num}
                    </span>
                    <b style={serifStyle} className="text-[19px] sm:text-[23px] font-normal leading-[1.12]">
                      {st.title}
                    </b>
                  </div>
                  <span className="text-[13px] sm:text-[14px] leading-relaxed opacity-85">{st.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Folio 04: Capabilities */}
        <section
          ref={(el) => {
            sectionRefs.current[3] = el;
          }}
          id="about"
          className="min-h-[100svh] flex items-end md:items-center px-[7vw] md:px-[6vw] pt-[42vh] pb-10 md:py-[90px]"
        >
          <div className="w-full md:w-[min(540px,46vw)]">
            <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.24em] text-[#9e3f55] dark:text-[#e8a8b8]/85">
              04 · Capabilities
            </div>
            <h2
              style={serifStyle}
              className="text-[38px] sm:text-[clamp(40px,4.8vw,72px)] font-normal leading-[0.98] tracking-[-0.015em] text-[#7a1e33] dark:text-[#e8a8b8] mb-5"
            >
              Precision legal craft, <em className="italic">automated</em>.
            </h2>
            <ul className="list-none">
              {CAPABILITY_ITEMS.map((cap) => (
                <li
                  key={cap.title}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3.5 border-t border-[#c86b82]/35 py-2.5 sm:py-3"
                >
                  <div>
                    <b style={serifStyle} className="block text-[19px] sm:text-[23px] font-normal leading-[1.12]">
                      {cap.title}
                    </b>
                    <span className="mt-1 inline-block text-[10px] font-bold tracking-[0.18em] text-[#9e3f55] dark:text-[#e8a8b8]/80">
                      {cap.metric}
                    </span>
                  </div>
                  <span className="text-[13px] sm:text-[14px] leading-relaxed opacity-85">{cap.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Folio 05: Schedule of Fees */}
        <section
          ref={(el) => {
            sectionRefs.current[4] = el;
          }}
          id="pricing"
          className="min-h-[100svh] flex items-end md:items-center px-[7vw] md:px-[6vw] pt-[42vh] pb-10 md:py-[90px]"
        >
          <div className="w-full md:w-[min(540px,46vw)]">
            <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.24em] text-[#9e3f55] dark:text-[#e8a8b8]/85">
              05 · Schedule of Fees
            </div>
            <h2
              style={serifStyle}
              className="text-[38px] sm:text-[clamp(40px,4.8vw,72px)] font-normal leading-[0.98] tracking-[-0.015em] text-[#7a1e33] dark:text-[#e8a8b8] mb-5"
            >
              Transparent <em className="italic">tiers</em> for every scale.
            </h2>

            <div className="mb-5 flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={billingCycle === 'monthly'}
                onClick={() => setBillingCycle('monthly')}
                className={`cursor-pointer rounded-full border px-4 py-1.5 text-[12px] font-bold uppercase tracking-wider transition-colors ${
                  billingCycle === 'monthly'
                    ? 'border-[#7a1e33] bg-[#7a1e33] text-[#fdf5f7] dark:border-[#e8a8b8] dark:bg-[#e8a8b8] dark:text-[#2b1b1e]'
                    : 'border-[#c86b82]/40 bg-transparent text-[#2b1b1e] dark:text-[#f6d5dc]'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                aria-pressed={billingCycle === 'annual'}
                onClick={() => setBillingCycle('annual')}
                className={`cursor-pointer rounded-full border px-4 py-1.5 text-[12px] font-bold uppercase tracking-wider transition-colors ${
                  billingCycle === 'annual'
                    ? 'border-[#7a1e33] bg-[#7a1e33] text-[#fdf5f7] dark:border-[#e8a8b8] dark:bg-[#e8a8b8] dark:text-[#2b1b1e]'
                    : 'border-[#c86b82]/40 bg-transparent text-[#2b1b1e] dark:text-[#f6d5dc]'
                }`}
              >
                Annual · Save 17%
              </button>
            </div>

            <ul className="list-none">
              {plans.length > 0
                ? plans.map((plan, idx) => {
                    const isEnterprise = isCustomEnterprisePlan(plan);
                    const isCompleteAi =
                      plan.slug === 'complete_ai' || plan.name.toLowerCase().includes('complete ai');
                    const breakdown = getPlanBillingBreakdown(plan, billingCycle);
                    const note = isEnterprise
                      ? 'Talk to sales'
                      : isCompleteAi
                        ? 'Unlimited INK AI drafting'
                        : idx === 1
                          ? 'Most popular'
                          : '';

                    return (
                      <li
                        key={plan.id}
                        className="group grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3.5 border-t border-[#c86b82]/35 py-2.5 sm:py-3"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectPlan(plan)}
                          className="cursor-pointer text-left flex items-center gap-1.5 group-hover:text-[#7a1e33] dark:group-hover:text-[#e8a8b8] transition-colors"
                        >
                          <b style={serifStyle} className="text-[19px] sm:text-[23px] font-normal leading-[1.12]">
                            {plan.name.replace(/ Plan$/i, '')}
                          </b>
                          <ArrowUpRight size={14} className="opacity-40 group-hover:opacity-100 transition-opacity" />
                        </button>
                        <span className="text-[14px]">
                          <strong className="text-[17px] sm:text-[18px] text-[#7a1e33] dark:text-[#e8a8b8]">
                            {isEnterprise ? 'Custom' : formatInrAmount(breakdown.baseAmount)}
                          </strong>{' '}
                          {!isEnterprise && (billingCycle === 'annual' ? '/ year' : '/ month')}
                          <small className="block text-[12px] opacity-80">
                            {!isEnterprise
                              ? `${formatInrAmount(breakdown.totalAmount)} incl. 18% GST · `
                              : ''}
                            {note || `${plan.max_agreements_per_month} docs/mo`}
                          </small>
                        </span>
                      </li>
                    );
                  })
                : FALLBACK_PLANS.map((fp) => {
                    const isEnt = fp.monthly === 0;
                    const amount = billingCycle === 'annual' ? Math.round(fp.monthly * 12 * 0.83) : fp.monthly;
                    return (
                      <li
                        key={fp.id}
                        className="group grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3.5 border-t border-[#c86b82]/35 py-2.5 sm:py-3"
                      >
                        <button
                          type="button"
                          onClick={() => (isEnt ? setActiveView('contact_sales') : goToRegister())}
                          className="cursor-pointer text-left flex items-center gap-1.5 group-hover:text-[#7a1e33] dark:group-hover:text-[#e8a8b8]"
                        >
                          <b style={serifStyle} className="text-[19px] sm:text-[23px] font-normal leading-[1.12]">
                            {fp.name}
                          </b>
                          <ArrowUpRight size={14} className="opacity-40 group-hover:opacity-100" />
                        </button>
                        <span className="text-[14px]">
                          <strong className="text-[17px] sm:text-[18px] text-[#7a1e33] dark:text-[#e8a8b8]">
                            {isEnt ? 'Custom' : formatInrAmount(amount)}
                          </strong>{' '}
                          {!isEnt && (billingCycle === 'annual' ? '/ year' : '/ month')}
                          <small className="block text-[12px] opacity-80">
                            {!isEnt ? `${formatInrAmount(Math.round(amount * 1.18))} incl. 18% GST · ` : ''}
                            {fp.note}
                          </small>
                        </span>
                      </li>
                    );
                  })}
            </ul>
          </div>
        </section>

        {/* Folio 06: Execution & Seal */}
        <section
          ref={(el) => {
            sectionRefs.current[5] = el;
          }}
          id="connect"
          className="min-h-[100svh] flex items-end md:items-center px-[7vw] md:px-[6vw] pt-[42vh] pb-10 md:py-[90px]"
        >
          <div className="w-full md:w-[min(540px,46vw)]">
            <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.24em] text-[#9e3f55] dark:text-[#e8a8b8]/85">
              06 · Execution &amp; Seal
            </div>
            <h2
              style={serifStyle}
              className="text-[38px] sm:text-[clamp(40px,4.8vw,72px)] font-normal leading-[0.98] tracking-[-0.015em] text-[#7a1e33] dark:text-[#e8a8b8] mb-5"
            >
              Your signature <em className="italic">seals</em> the record.
            </h2>
            <p className="mb-7 max-w-[44ch] text-[15px] sm:text-[16px] leading-relaxed opacity-85">
              Launch your workspace, invite your team, and execute your first binding agreement in
              minutes.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={goToRegister}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-[#7a1e33] bg-[#7a1e33] px-5 py-2.5 text-[14px] font-bold text-[#fdf5f7] dark:border-[#e8a8b8] dark:bg-[#e8a8b8] dark:text-[#2b1b1e] transition-opacity hover:opacity-90"
              >
                <span>Register your company</span>
                <ArrowUpRight size={15} />
              </button>
              <button
                type="button"
                onClick={() => setActiveView('contact_sales')}
                className="cursor-pointer rounded-full border border-[#c86b82]/40 px-5 py-2.5 text-[14px] font-bold text-[#2b1b1e] dark:text-[#f6d5dc] hover:border-[#7a1e33] dark:hover:border-[#e8a8b8] transition-colors"
              >
                Contact sales
              </button>
            </div>
            <footer className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] opacity-75">
              <span>GSIGN by Genemax IT Solution Private Limited</span>
              <button
                type="button"
                onClick={() => setActiveView('pricing')}
                className="cursor-pointer underline-offset-2 hover:underline"
              >
                Full Pricing
              </button>
              <button
                type="button"
                onClick={() => setActiveView('privacy_policy')}
                className="cursor-pointer underline-offset-2 hover:underline"
              >
                Privacy
              </button>
              <button
                type="button"
                onClick={() => setActiveView('terms_conditions')}
                className="cursor-pointer underline-offset-2 hover:underline"
              >
                Terms
              </button>
            </footer>
          </div>
        </section>
      </main>
    </div>
  );
};
