import React, { useCallback, useEffect, useRef, useState } from 'react';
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

const PROBLEM_ITEMS: Array<[string, string]> = [
  ['Word templates', 'Copies drift and versions get confused.'],
  ['Print and scan', 'Every signature waits on hardware and inboxes.'],
  ['Compliance blind spots', 'Who signed what, and when, is hard to show.'],
  ['Lost PDFs', 'Signed files hide in drives and mail threads.'],
];

const SOLUTION_ITEMS: Array<[string, string]> = [
  ['INK AI', 'Describe the agreement you need.'],
  ['Assemble', 'Arrange clauses and signing fields.'],
  ['OTP and e-sign', 'Signers confirm their identity, then sign.'],
  ['Vault', 'The signed record stays in one place.'],
];

const OFFER_ITEMS: Array<[string, string]> = [
  ['INK AI drafting', 'Start from a plain-language request.'],
  ['Templates', 'Write standard terms once.'],
  ['Signing fields', 'Show each signer where to act.'],
  ['Verified signatures', 'Identity check before signing.'],
  ['Document vault', 'Find signed agreements again.'],
];

const FALLBACK_PLANS: Array<{
  id: string;
  name: string;
  slug: string;
  monthly: number;
  note: string;
}> = [
  { id: 'starter', name: 'Starter Plan', slug: 'starter', monthly: 499, note: '25 documents/month · 5 AI agreements' },
  { id: 'business', name: 'Business Plan', slug: 'business', monthly: 1499, note: 'Most popular · 100 docs/month' },
  { id: 'professional', name: 'Professional Plan', slug: 'professional', monthly: 2999, note: '300 docs/month · 50 AI agreements' },
  { id: 'complete_ai', name: 'Complete AI Plan', slug: 'complete_ai', monthly: 5999, note: 'Unlimited INK AI drafting' },
  { id: 'enterprise', name: 'Enterprise Plan', slug: 'enterprise', monthly: 0, note: 'Talk to sales' },
];

const CHAPTER_LABELS = ['Intro', 'Problem', 'Solution', 'Offerings', 'Plans', 'Connect'];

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
        // Fallback summary remains visible cleanly
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Chapter progress holds slightly while reading each section, then morphs smoothly (0..5)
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

  return (
    <div
      style={bodyStyle}
      className="relative min-h-screen overflow-x-clip bg-[#fdf5f7] text-[#2b1b1e] dark:bg-[#2b1b1e] dark:text-[#f6d5dc] antialiased transition-colors duration-300"
    >
      {/* Fixed Radial Atmospheric Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse at 72% 50%, #4a2c33, transparent 62%)'
            : 'radial-gradient(ellipse at 72% 50%, #f6d5dc, transparent 62%)',
        }}
      />

      {/* 3D WebGL Rose Petal Morphing Point Cloud */}
      <PetalCloudCanvas getProgress={getScrollProgress} isDark={isDark} />

      {/* Minimal Fixed Header */}
      <header className="fixed inset-x-0 top-0 z-30 flex items-center justify-between px-[6vw] py-4">
        <button
          type="button"
          onClick={() => scrollToChapter(0)}
          style={serifStyle}
          className="cursor-pointer text-[30px] font-normal leading-none text-[#7a1e33] dark:text-[#e8a8b8] focus-visible:outline-2 focus-visible:outline-[#c86b82]"
        >
          GSIGN
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={(e) => toggleTheme(e)}
            className="cursor-pointer rounded-full border border-[#c86b82]/35 px-4 py-2 text-[13px] font-bold text-[#2b1b1e] dark:text-[#f6d5dc] hover:border-[#7a1e33] dark:hover:border-[#e8a8b8] transition-colors"
          >
            {isDark ? 'Light' : 'Dark'}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('signin')}
            className="hidden sm:inline-block cursor-pointer rounded-full border border-[#c86b82]/35 px-4 py-2 text-[13px] font-bold text-[#2b1b1e] dark:text-[#f6d5dc] hover:border-[#7a1e33] dark:hover:border-[#e8a8b8] transition-colors"
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={goToRegister}
            className="cursor-pointer rounded-full border border-[#7a1e33] bg-[#7a1e33] px-5 py-2 text-[13px] font-bold text-[#fdf5f7] dark:border-[#e8a8b8] dark:bg-[#e8a8b8] dark:text-[#2b1b1e] transition-opacity hover:opacity-90"
          >
            Register
          </button>
        </div>
      </header>

      {/* Right-Edge Chapter Indicator Dots */}
      <nav
        aria-label="Chapters"
        className="fixed right-2 sm:right-3 top-1/2 z-30 -translate-y-1/2 grid gap-1"
      >
        {CHAPTER_LABELS.map((label, idx) => {
          const isCurrent = activeChapter === idx;
          return (
            <button
              key={label}
              type="button"
              aria-label={`Chapter ${idx + 1}: ${label}`}
              aria-current={isCurrent ? 'true' : undefined}
              onClick={() => scrollToChapter(idx)}
              className="group grid h-5 w-5 place-items-center bg-transparent border-0 p-0 cursor-pointer"
            >
              <span
                className={`block w-1.5 rounded-full bg-[#7a1e33] dark:bg-[#e8a8b8] transition-all duration-300 ${
                  isCurrent ? 'h-[18px] opacity-100' : 'h-1.5 opacity-35 group-hover:opacity-75'
                }`}
              />
            </button>
          );
        })}
      </nav>

      {/* 6 Editorial Scroll Chapters */}
      <main className="relative z-10">
        {/* Chapter 1: Hero */}
        <section
          ref={(el) => {
            sectionRefs.current[0] = el;
          }}
          id="top"
          className="min-h-[100svh] flex items-end md:items-center px-[7vw] md:px-[6vw] pt-[42vh] pb-10 md:py-[90px]"
        >
          <div className="w-full md:w-[min(520px,45vw)]">
            <h1
              style={serifStyle}
              className="text-[46px] sm:text-[clamp(46px,6.2vw,96px)] font-normal leading-[0.96] tracking-[-0.015em] text-[#7a1e33] dark:text-[#e8a8b8] mb-5"
            >
              Every agreement, from first word to final signature.
            </h1>
            <p className="mb-6 max-w-[44ch] text-[15px] sm:text-[16px] leading-relaxed opacity-90">
              Draft with INK AI, reuse templates, place signing fields and collect verified
              electronic signatures in one platform.
            </p>
            <button
              type="button"
              onClick={goToRegister}
              className="cursor-pointer rounded-full border border-[#7a1e33] bg-[#7a1e33] px-5 py-2.5 text-[14px] font-bold text-[#fdf5f7] dark:border-[#e8a8b8] dark:bg-[#e8a8b8] dark:text-[#2b1b1e] transition-opacity hover:opacity-90"
            >
              Register your company
            </button>
          </div>
        </section>

        {/* Chapter 2: Problem */}
        <section
          ref={(el) => {
            sectionRefs.current[1] = el;
          }}
          id="problem"
          className="min-h-[100svh] flex items-end md:items-center px-[7vw] md:px-[6vw] pt-[42vh] pb-10 md:py-[90px]"
        >
          <div className="w-full md:w-[min(520px,45vw)]">
            <h2
              style={serifStyle}
              className="text-[38px] sm:text-[clamp(40px,4.8vw,72px)] font-normal leading-[0.98] tracking-[-0.015em] text-[#7a1e33] dark:text-[#e8a8b8] mb-5"
            >
              Paper habits scatter your business.
            </h2>
            <ul className="list-none">
              {PROBLEM_ITEMS.map(([title, desc]) => (
                <li
                  key={title}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3.5 border-t border-[#c86b82]/35 py-2.5 sm:py-3"
                >
                  <b style={serifStyle} className="text-[19px] sm:text-[23px] font-normal leading-[1.15]">
                    {title}
                  </b>
                  <span className="text-[14px] leading-relaxed">{desc}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Chapter 3: Solution */}
        <section
          ref={(el) => {
            sectionRefs.current[2] = el;
          }}
          id="solution"
          className="min-h-[100svh] flex items-end md:items-center px-[7vw] md:px-[6vw] pt-[42vh] pb-10 md:py-[90px]"
        >
          <div className="w-full md:w-[min(520px,45vw)]">
            <h2
              style={serifStyle}
              className="text-[38px] sm:text-[clamp(40px,4.8vw,72px)] font-normal leading-[0.98] tracking-[-0.015em] text-[#7a1e33] dark:text-[#e8a8b8] mb-5"
            >
              One thread from draft to vault.
            </h2>
            <ul className="list-none">
              {SOLUTION_ITEMS.map(([title, desc]) => (
                <li
                  key={title}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3.5 border-t border-[#c86b82]/35 py-2.5 sm:py-3"
                >
                  <b style={serifStyle} className="text-[19px] sm:text-[23px] font-normal leading-[1.15]">
                    {title}
                  </b>
                  <span className="text-[14px] leading-relaxed">{desc}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Chapter 4: Offerings / About */}
        <section
          ref={(el) => {
            sectionRefs.current[3] = el;
          }}
          id="about"
          className="min-h-[100svh] flex items-end md:items-center px-[7vw] md:px-[6vw] pt-[42vh] pb-10 md:py-[90px]"
        >
          <div className="w-full md:w-[min(520px,45vw)]">
            <h2
              style={serifStyle}
              className="text-[38px] sm:text-[clamp(40px,4.8vw,72px)] font-normal leading-[0.98] tracking-[-0.015em] text-[#7a1e33] dark:text-[#e8a8b8] mb-5"
            >
              Everything an agreement needs.
            </h2>
            <ul className="list-none">
              {OFFER_ITEMS.map(([title, desc]) => (
                <li
                  key={title}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3.5 border-t border-[#c86b82]/35 py-2.5 sm:py-3"
                >
                  <b style={serifStyle} className="text-[19px] sm:text-[23px] font-normal leading-[1.15]">
                    {title}
                  </b>
                  <span className="text-[14px] leading-relaxed">{desc}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Chapter 5: Live Plans & Pricing */}
        <section
          ref={(el) => {
            sectionRefs.current[4] = el;
          }}
          id="pricing"
          className="min-h-[100svh] flex items-end md:items-center px-[7vw] md:px-[6vw] pt-[42vh] pb-10 md:py-[90px]"
        >
          <div className="w-full md:w-[min(540px,46vw)]">
            <h2
              style={serifStyle}
              className="text-[38px] sm:text-[clamp(40px,4.8vw,72px)] font-normal leading-[0.98] tracking-[-0.015em] text-[#7a1e33] dark:text-[#e8a8b8] mb-5"
            >
              Choose your plan.
            </h2>

            <div className="mb-5 flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={billingCycle === 'monthly'}
                onClick={() => setBillingCycle('monthly')}
                className={`cursor-pointer rounded-full border px-4 py-2 text-[13px] font-bold transition-colors ${
                  billingCycle === 'monthly'
                    ? 'border-[#7a1e33] bg-[#7a1e33] text-[#fdf5f7] dark:border-[#e8a8b8] dark:bg-[#e8a8b8] dark:text-[#2b1b1e]'
                    : 'border-[#c86b82]/35 bg-transparent text-[#2b1b1e] dark:text-[#f6d5dc]'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                aria-pressed={billingCycle === 'annual'}
                onClick={() => setBillingCycle('annual')}
                className={`cursor-pointer rounded-full border px-4 py-2 text-[13px] font-bold transition-colors ${
                  billingCycle === 'annual'
                    ? 'border-[#7a1e33] bg-[#7a1e33] text-[#fdf5f7] dark:border-[#e8a8b8] dark:bg-[#e8a8b8] dark:text-[#2b1b1e]'
                    : 'border-[#c86b82]/35 bg-transparent text-[#2b1b1e] dark:text-[#f6d5dc]'
                }`}
              >
                Annual, save 17%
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
                        className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3.5 border-t border-[#c86b82]/35 py-2.5 sm:py-3"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectPlan(plan)}
                          style={serifStyle}
                          className="cursor-pointer text-left text-[19px] sm:text-[23px] font-normal leading-[1.15] hover:text-[#7a1e33] dark:hover:text-[#e8a8b8] transition-colors"
                        >
                          {plan.name.replace(/ Plan$/i, '')}
                        </button>
                        <span className="text-[14px]">
                          <strong className="text-[17px] sm:text-[18px] text-[#7a1e33] dark:text-[#e8a8b8]">
                            {isEnterprise ? 'Custom' : formatInrAmount(breakdown.baseAmount)}
                          </strong>{' '}
                          {!isEnterprise && (billingCycle === 'annual' ? 'a year' : 'a month')}
                          <small className="block text-[12px] opacity-80">
                            {!isEnterprise
                              ? `${formatInrAmount(breakdown.totalAmount)} with 18% GST. `
                              : ''}
                            {note}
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
                        className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3.5 border-t border-[#c86b82]/35 py-2.5 sm:py-3"
                      >
                        <button
                          type="button"
                          onClick={() => (isEnt ? setActiveView('contact_sales') : goToRegister())}
                          style={serifStyle}
                          className="cursor-pointer text-left text-[19px] sm:text-[23px] font-normal leading-[1.15] hover:text-[#7a1e33] dark:hover:text-[#e8a8b8]"
                        >
                          {fp.name.replace(/ Plan$/i, '')}
                        </button>
                        <span className="text-[14px]">
                          <strong className="text-[17px] sm:text-[18px] text-[#7a1e33] dark:text-[#e8a8b8]">
                            {isEnt ? 'Custom' : formatInrAmount(amount)}
                          </strong>{' '}
                          {!isEnt && (billingCycle === 'annual' ? 'a year' : 'a month')}
                          <small className="block text-[12px] opacity-80">
                            {!isEnt ? `${formatInrAmount(Math.round(amount * 1.18))} with 18% GST. ` : ''}
                            {fp.note}
                          </small>
                        </span>
                      </li>
                    );
                  })}
            </ul>
          </div>
        </section>

        {/* Chapter 6: Closing / Signature */}
        <section
          ref={(el) => {
            sectionRefs.current[5] = el;
          }}
          id="connect"
          className="min-h-[100svh] flex items-end md:items-center px-[7vw] md:px-[6vw] pt-[42vh] pb-10 md:py-[90px]"
        >
          <div className="w-full md:w-[min(520px,45vw)]">
            <h2
              style={serifStyle}
              className="text-[38px] sm:text-[clamp(40px,4.8vw,72px)] font-normal leading-[0.98] tracking-[-0.015em] text-[#7a1e33] dark:text-[#e8a8b8] mb-5"
            >
              Your signature completes the story.
            </h2>
            <p className="mb-6 max-w-[44ch] text-[15px] sm:text-[16px] leading-relaxed">
              Register your company and send your first agreement.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={goToRegister}
                className="cursor-pointer rounded-full border border-[#7a1e33] bg-[#7a1e33] px-5 py-2.5 text-[14px] font-bold text-[#fdf5f7] dark:border-[#e8a8b8] dark:bg-[#e8a8b8] dark:text-[#2b1b1e] transition-opacity hover:opacity-90"
              >
                Register your company
              </button>
              <button
                type="button"
                onClick={() => setActiveView('contact_sales')}
                className="cursor-pointer rounded-full border border-[#c86b82]/35 px-5 py-2.5 text-[14px] font-bold text-[#2b1b1e] dark:text-[#f6d5dc] hover:border-[#7a1e33] dark:hover:border-[#e8a8b8] transition-colors"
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
