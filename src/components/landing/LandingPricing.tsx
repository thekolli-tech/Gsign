import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api';
import securityShieldImg from '../../assets/landing_security_shield.jpg';
import { useScrollReveal } from './useScrollReveal';
import { SpotlightTiltCard } from './MotionPrimitives';
import {
  ANNUAL_DISCOUNT_LABEL,
  PublicSubscriptionPlan,
  formatInrAmount,
  getPlanBillingBreakdown,
  isCustomEnterprisePlan,
  isPlanPurchasable,
  normalizeSubscriptionPlan,
} from '../../utils/pricing';

interface LandingPricingProps {
  onSelectPlan: (planId: string, billingCycle: 'monthly' | 'annual') => void;
  onContactSales: () => void;
  onViewFullPricing: () => void;
}

export const LandingPricing: React.FC<LandingPricingProps> = ({
  onSelectPlan,
  onContactSales,
  onViewFullPricing,
}) => {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [plans, setPlans] = useState<PublicSubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rows = await api.getSubscriptionPlans();
        if (!active) return;
        const normalized = Array.isArray(rows) ? rows.map(normalizeSubscriptionPlan) : [];
        setPlans(normalized);
        setLoadFailed(normalized.length === 0);
      } catch {
        if (!active) return;
        setPlans([]);
        setLoadFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const { ref, visible } = useScrollReveal<HTMLElement>(0.12);
  const displayedPlans = plans;

  return (
    <section ref={ref} id="pricing" className="py-6 sm:py-8">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Top Row: Security Vault Banner + Header & Billing Toggle */}
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          {/* Left: Security Lighter Burgundy Card */}
          <div className={`lg:col-span-5 landing-reveal ${visible ? 'is-visible' : ''}`}>
            <SpotlightTiltCard maxTilt={5} className="relative overflow-hidden rounded-3xl border border-[#C86B82]/45 bg-gradient-to-br from-[#F6D5DC] via-[#E8A8B8] to-[#C86B82] dark:from-[#3B2429] dark:via-[#4A2C33] dark:to-[#2B1B1E] p-5 text-[#2B1B1E] dark:text-[#F6D5DC] shadow-xl">
              <div className="grid items-center gap-4 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <img
                    src={securityShieldImg}
                    alt="Encrypted Document Vault Security Shield"
                    className="mx-auto h-32 w-32 rounded-2xl object-cover shadow-lg ring-1 ring-[#C86B82]/40 landing-float"
                  />
                </div>
                <div className="space-y-2.5 sm:col-span-7">
                  <h3 className="text-lg font-extrabold leading-snug text-[#2B1B1E] dark:text-[#F6D5DC]">
                    Your Documents Deserve a Secure Home
                  </h3>
                  <ul className="space-y-1 text-xs text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
                    {['Encrypted Storage', 'Access Controls', 'Audit Trail & History'].map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <CheckCircle2 size={13} className="shrink-0 text-[#7A1E33] dark:text-[#E8A8B8]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={onViewFullPricing}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#9E3F55]/40 bg-white/85 dark:bg-[#3B2429] px-3.5 py-1.5 text-xs font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] transition-colors hover:bg-white dark:hover:bg-[#4A2C33] cursor-pointer"
                  >
                    <span>Compare Full Specs</span>
                    <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            </SpotlightTiltCard>
          </div>

          {/* Right: Heading + Monthly / Annual Billing Toggle */}
          <div className="lg:col-span-7 flex flex-col justify-center space-y-4">
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#9E3F55] dark:text-[#E8A8B8]">
                SCHEDULE B · COMMERCIAL FEES &amp; PLANS
              </p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC]">
                Simple Plans for Every Need
              </h2>
              <p className="mt-1.5 text-sm text-[#2B1B1E]/75 dark:text-[#F6D5DC]/80">
                From solo agreements to unlimited INK AI drafting and enterprise domains—every plan includes 18% GST invoicing and tamper-proof audit trails.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center rounded-full border border-[#C86B82]/40 dark:border-[#E8A8B8]/25 bg-white dark:bg-[#2D1926] p-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    billingCycle === 'monthly'
                      ? 'bg-[#7A1E33] text-white shadow-xs'
                      : 'text-[#2B1B1E]/70 dark:text-[#E8A8B8] hover:text-[#2B1B1E] dark:hover:text-white'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    billingCycle === 'annual'
                      ? 'bg-[#7A1E33] text-white shadow-xs'
                      : 'text-[#2B1B1E]/70 dark:text-[#E8A8B8] hover:text-[#2B1B1E] dark:hover:text-white'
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
        </div>

        {/* Full Package Grid: Shows ALL Active Packages (Starter, Business, Professional, Complete AI, Enterprise) */}
        {loading && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[0, 1, 2, 3, 4].map((slot) => (
              <div key={slot} className="h-64 animate-pulse rounded-2xl border border-[#E8A8B8]/40 dark:border-[#C86B82]/30 bg-white dark:bg-[#3B2429] p-5" />
            ))}
          </div>
        )}

        {!loading && loadFailed && (
          <div className="rounded-2xl border border-[#E8A8B8]/40 dark:border-[#C86B82]/30 bg-white dark:bg-[#3B2429] p-6 text-center shadow-xs">
            <h3 className="text-base font-bold text-[#2B1B1E] dark:text-[#F6D5DC]">Explore GSign Workspace Plans</h3>
            <p className="mt-1 text-xs text-[#2B1B1E]/70 dark:text-[#E8A8B8]/80">
              View live subscription tiers, agreement quotas, and enterprise options.
            </p>
            <div className="mt-4 flex justify-center gap-2.5">
              <button
                type="button"
                onClick={onViewFullPricing}
                className="rounded-full bg-[#7A1E33] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                View Pricing
              </button>
              <button
                type="button"
                onClick={onContactSales}
                className="rounded-full border border-[#C86B82]/40 bg-white dark:bg-[#4A2C33] px-4 py-2 text-xs font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] cursor-pointer"
              >
                Contact Us
              </button>
            </div>
          </div>
        )}

        {!loading && !loadFailed && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {displayedPlans.map((plan, index) => {
              const isEnterprise = isCustomEnterprisePlan(plan);
              const isCompleteAi =
                plan.slug === 'complete_ai' || plan.name.toLowerCase().includes('complete ai');
              const purchasable = isPlanPurchasable(plan);
              const highlighted = !isEnterprise && (index === 1 || isCompleteAi);
              const breakdown = getPlanBillingBreakdown(plan, billingCycle);
              const formattedPrice = formatInrAmount(breakdown.baseAmount);
              const topFeatures = plan.features.slice(0, 3);

              return (
                <div
                  key={plan.id}
                  style={{ transitionDelay: `${index * 70}ms` }}
                  className={`relative flex flex-col justify-between rounded-2xl liquid-glass p-4 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl landing-reveal ${visible ? 'is-visible' : ''} ${
                    isCompleteAi
                      ? 'ring-2 ring-[#9E3F55] dark:ring-[#E8A8B8] shadow-lg shadow-[#C86B82]/25'
                      : highlighted
                        ? 'ring-2 ring-[#C86B82]/75 shadow-md'
                        : ''
                  }`}
                >
                  {isCompleteAi ? (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-[#7A1E33] to-[#C86B82] px-2.5 py-0.5 text-[10px] font-bold text-white shadow-xs whitespace-nowrap">
                      Full INK AI
                    </span>
                  ) : highlighted ? (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-[#9E3F55] px-2.5 py-0.5 text-[10px] font-bold text-white shadow-xs whitespace-nowrap">
                      Most Popular
                    </span>
                  ) : null}

                  <div>
                    <h3 className="text-sm font-bold text-[#2B1B1E] dark:text-[#F6D5DC] text-center">
                      {plan.name}
                    </h3>
                    <p className="mt-0.5 text-center text-[11px] text-[#2B1B1E]/65 dark:text-[#E8A8B8]/80">
                      {isEnterprise
                        ? 'For large organisations'
                        : isCompleteAi
                          ? 'Unlimited INK AI usage'
                          : index === 1
                            ? 'For growing businesses'
                            : index === 2
                              ? 'For high-volume teams'
                              : 'Perfect for personal use'}
                    </p>
                    <div className="mt-3 text-center">
                      <span className="text-xl font-extrabold text-[#2B1B1E] dark:text-white">
                        {isEnterprise ? 'Custom Pricing' : formattedPrice}
                      </span>
                      {!isEnterprise && (
                        <span className="text-[11px] text-[#2B1B1E]/65 dark:text-[#E8A8B8]/85">
                          {billingCycle === 'annual' ? ' /yr' : ' /mo'}
                        </span>
                      )}
                      {!isEnterprise && (
                        <div className="mt-0.5 text-[10px] text-[#2B1B1E]/55 dark:text-[#E8A8B8]/70">
                          + 18% GST ({formatInrAmount(breakdown.totalAmount)} total)
                        </div>
                      )}
                    </div>

                    {topFeatures.length > 0 && (
                      <ul className="mt-3.5 space-y-1.5 border-t border-[#E8A8B8]/35 dark:border-[#C86B82]/20 pt-3 text-[11px] text-[#2B1B1E]/80 dark:text-[#F6D5DC]/85">
                        {topFeatures.map((feat) => (
                          <li key={feat} className="flex items-start gap-1.5 leading-snug">
                            <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-[#9E3F55] dark:text-[#E8A8B8]" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="mt-4">
                    {isEnterprise ? (
                      <button
                        type="button"
                        onClick={onContactSales}
                        className="h-8 w-full rounded-full border border-[#C86B82]/45 bg-white dark:bg-[#3B2429] text-xs font-semibold text-[#7A1E33] dark:text-[#F6D5DC] hover:bg-[#FDF5F7] dark:hover:bg-[#4A2C33] cursor-pointer"
                      >
                        Contact Us
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!purchasable}
                        onClick={() => onSelectPlan(plan.id, billingCycle)}
                        className={`h-8 w-full rounded-full text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer ${
                          isCompleteAi
                            ? 'bg-gradient-to-r from-[#7A1E33] to-[#C86B82] text-white shadow-sm hover:opacity-95'
                            : 'bg-[#7A1E33] text-white hover:bg-[#9E3F55]'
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
  );
};
