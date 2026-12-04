import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api';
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

  const displayedPlans = plans.slice(0, 3);

  return (
    <section id="pricing" className="py-14 sm:py-18">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left: Security Japanese Sakura Card */}
          <div className="lg:col-span-5">
            <div className="relative overflow-hidden rounded-3xl border border-[#F7B9C4] dark:border-rose-300/25 bg-gradient-to-br from-[#FFF5F8] via-[#FFE4EC] to-[#FADADD] dark:from-[#2D1926] dark:via-[#381E2E] dark:to-[#22121C] p-6 text-[#1F1720] dark:text-rose-50 shadow-xl">
              <div className="grid items-center gap-4 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <img
                    src={securityShieldImg}
                    alt="Encrypted Document Vault Security Shield"
                    className="mx-auto h-36 w-36 rounded-2xl object-cover shadow-lg ring-1 ring-[#F291A3] dark:ring-rose-300/30"
                  />
                </div>
                <div className="space-y-3 sm:col-span-7">
                  <h3 className="text-xl font-extrabold leading-snug text-[#1F1720] dark:text-rose-50">
                    Your Documents Deserve a Secure Home
                  </h3>
                  <ul className="space-y-1.5 text-xs text-[#1F1720]/85 dark:text-rose-100/85">
                    {['Encrypted Storage', 'Access Controls', 'Audit Trail & History'].map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="shrink-0 text-[#E25B76] dark:text-rose-300" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={onViewFullPricing}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#F291A3] dark:border-rose-300/30 bg-white/85 dark:bg-rose-950/60 px-4 py-1.5 text-xs font-semibold text-[#1F1720] dark:text-rose-50 transition-colors hover:bg-white dark:hover:bg-rose-900/60 cursor-pointer"
                  >
                    <span>Learn More</span>
                    <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            </div>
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
                      : 'text-slate-600 hover:text-slate-950'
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
                      : 'text-slate-600 hover:text-slate-950'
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
                  <div key={slot} className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white p-5" />
                ))}
              </div>
            )}

            {!loading && loadFailed && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs">
                <h3 className="text-base font-bold text-slate-950">Explore GSign Workspace Plans</h3>
                <p className="mt-1 text-xs text-slate-500">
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
                    className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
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
                      className={`relative flex flex-col justify-between rounded-2xl liquid-glass p-5 transition-all ${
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
                        <h3 className="text-base font-bold text-slate-950 text-center">{plan.name}</h3>
                        <p className="mt-0.5 text-center text-[11px] text-slate-500">
                          {isEnterprise ? 'For large organisations' : highlighted ? 'For growing businesses' : 'Perfect for personal use'}
                        </p>
                        <div className="mt-4 text-center">
                          <span className="text-2xl font-extrabold text-slate-950">
                            {isEnterprise ? 'Custom Pricing' : formattedPrice}
                          </span>
                          {!isEnterprise && (
                            <span className="text-xs text-slate-500">
                              {billingCycle === 'annual' ? ' /year' : ' /month'}
                            </span>
                          )}
                          {!isEnterprise && (
                            <div className="mt-1 text-[10px] text-slate-400">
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
                            className="h-9 w-full rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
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
