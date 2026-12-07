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
  const displayedPlans = plans.slice(0, 3);

  return (
    <section ref={ref} id="pricing" className="py-14 sm:py-18">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left: Security Lighter Burgundy Card */}
          <div className={`lg:col-span-5 landing-reveal ${visible ? 'is-visible' : ''}`}>
            <SpotlightTiltCard maxTilt={5} className="relative overflow-hidden rounded-3xl border border-[#C86B82]/45 bg-gradient-to-br from-[#F6D5DC] via-[#E8A8B8] to-[#C86B82] dark:from-[#3B2429] dark:via-[#4A2C33] dark:to-[#2B1B1E] p-6 text-[#2B1B1E] dark:text-[#F6D5DC] shadow-xl">
              <div className="grid items-center gap-4 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <img
                    src={securityShieldImg}
                    alt="Encrypted Document Vault Security Shield"
                    className="mx-auto h-36 w-36 rounded-2xl object-cover shadow-lg ring-1 ring-[#C86B82]/40 landing-float"
                  />
                </div>
                <div className="space-y-3 sm:col-span-7">
                  <h3 className="text-xl font-extrabold leading-snug text-[#2B1B1E] dark:text-[#F6D5DC]">
                    Your Documents Deserve a Secure Home
                  </h3>
                  <ul className="space-y-1.5 text-xs text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
                    {['Encrypted Storage', 'Access Controls', 'Audit Trail & History'].map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="shrink-0 text-[#7A1E33] dark:text-[#E8A8B8]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={onViewFullPricing}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#9E3F55]/40 bg-white/85 dark:bg-[#3B2429] px-4 py-1.5 text-xs font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] transition-colors hover:bg-white dark:hover:bg-[#4A2C33] cursor-pointer"
                  >
                    <span>Learn More</span>
                    <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            </SpotlightTiltCard>
          </div>

          {/* Right: Simple Plans for Every Need */}
          <div className="lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-violet-700 dark:text-rose-300">
                  SIMPLE PLANS
                </p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-rose-50">
                  Simple Plans for Every Need
                </h2>
              </div>

              <div className="inline-flex items-center rounded-full border border-violet-200 dark:border-rose-300/25 bg-white dark:bg-[#2D1926] p-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    billingCycle === 'monthly'
                      ? 'bg-violet-700 text-white'
                      : 'text-slate-600 dark:text-[#E8A8B8] hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                    billingCycle === 'annual'
                      ? 'bg-violet-700 text-white'
                      : 'text-slate-600 dark:text-[#E8A8B8] hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  <span>Annual</span>
                  <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] text-white">
                    {ANNUAL_DISCOUNT_LABEL}
                  </span>
                </button>
              </div>
            </div>

            {loading && (
              <div className="grid gap-4 sm:grid-cols-3">
                {[0, 1, 2].map((slot) => (
                  <div key={slot} className="h-52 animate-pulse rounded-2xl border border-slate-200 dark:border-[#C86B82]/30 bg-white dark:bg-[#3B2429] p-5" />
                ))}
              </div>
            )}

            {!loading && loadFailed && (
              <div className="rounded-2xl border border-slate-200 dark:border-[#C86B82]/30 bg-white dark:bg-[#3B2429] p-6 text-center shadow-xs">
                <h3 className="text-base font-bold text-slate-950 dark:text-[#F6D5DC]">Explore GSign Workspace Plans</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-[#E8A8B8]/80">
                  View live subscription tiers, agreement quotas, and enterprise options.
                </p>
                <div className="mt-4 flex justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={onViewFullPricing}
                    className="rounded-full bg-violet-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    View Pricing
                  </button>
                  <button
                    type="button"
                    onClick={onContactSales}
                    className="rounded-full border border-slate-200 dark:border-[#C86B82]/40 bg-white dark:bg-[#4A2C33] px-4 py-2 text-xs font-semibold text-slate-800 dark:text-[#F6D5DC] cursor-pointer"
                  >
                    Contact Us
                  </button>
                </div>
              </div>
            )}

            {!loading && !loadFailed && (
              <div className="grid gap-4 sm:grid-cols-3">
                {displayedPlans.map((plan, index) => {
                  const isEnterprise = isCustomEnterprisePlan(plan);
                  const purchasable = isPlanPurchasable(plan);
                  const highlighted = !isEnterprise && index === 1;
                  const breakdown = getPlanBillingBreakdown(plan, billingCycle);
                  const formattedPrice = formatInrAmount(breakdown.baseAmount);

                  return (
                    <div
                      key={plan.id}
                      style={{ transitionDelay: `${index * 90}ms` }}
                      className={`relative flex flex-col justify-between rounded-2xl liquid-glass p-5 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl landing-reveal ${visible ? 'is-visible' : ''} ${
                        highlighted
                          ? 'ring-2 ring-violet-600/80 shadow-lg shadow-violet-300/50'
                          : ''
                      }`}
                    >
                      {highlighted && (
                        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-violet-600 to-purple-600 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-xs whitespace-nowrap">
                          Most Popular
                        </span>
                      )}
                      <div>
                        <h3 className="text-base font-bold text-slate-950 dark:text-[#F6D5DC] text-center">{plan.name}</h3>
                        <p className="mt-0.5 text-center text-[11px] text-slate-500 dark:text-[#E8A8B8]/80">
                          {isEnterprise ? 'For large organisations' : highlighted ? 'For growing businesses' : 'Perfect for personal use'}
                        </p>
                        <div className="mt-4 text-center">
                          <span className="text-2xl font-extrabold text-slate-950 dark:text-white">
                            {isEnterprise ? 'Custom Pricing' : formattedPrice}
                          </span>
                          {!isEnterprise && (
                            <span className="text-xs text-slate-500 dark:text-[#E8A8B8]/85">
                              {billingCycle === 'annual' ? ' /year' : ' /month'}
                            </span>
                          )}
                          {!isEnterprise && (
                            <div className="mt-1 text-[10px] text-slate-400 dark:text-[#E8A8B8]/70">
                              + 18% GST ({formatInrAmount(breakdown.totalAmount)} total)
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-5">
                        {isEnterprise ? (
                          <button
                            type="button"
                            onClick={onContactSales}
                            className="h-9 w-full rounded-full border border-slate-200 dark:border-[#C86B82]/40 bg-white dark:bg-[#3B2429] text-xs font-semibold text-slate-900 dark:text-[#F6D5DC] hover:bg-slate-50 dark:hover:bg-[#4A2C33] cursor-pointer"
                          >
                            Contact Us
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!purchasable}
                            onClick={() => onSelectPlan(plan.id, billingCycle)}
                            className={`h-9 w-full rounded-full text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer ${
                              highlighted
                                ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-sm hover:from-violet-700 hover:to-purple-700'
                                : 'bg-violet-700 text-white hover:bg-violet-800'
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
        </div>
      </div>
    </section>
  );
};
