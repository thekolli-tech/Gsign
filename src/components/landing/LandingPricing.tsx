import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { api } from '../../services/api';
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

  return (
    <section id="pricing" className="py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full glass-panel px-3.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            Pricing
          </span>
          <h2 className="mt-4 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Simple, Transparent Plans
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
            Choose a workspace plan that fits your agreement volume and team size.
          </p>

          {/* Monthly / Annual Billing Toggle */}
          <div className="mt-6 inline-flex items-center rounded-full glass-panel p-1">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-all cursor-pointer ${
                billingCycle === 'monthly'
                  ? 'glass-nav-active text-slate-950 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-all cursor-pointer ${
                billingCycle === 'annual'
                  ? 'glass-nav-active text-slate-950 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950'
              }`}
            >
              <span>Annual</span>
              <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-semibold text-white whitespace-nowrap">
                {ANNUAL_DISCOUNT_LABEL}
              </span>
            </button>
          </div>
        </div>

        {loading && (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white p-6"
              />
            ))}
          </div>
        )}

        {!loading && loadFailed && (
          <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h3 className="text-lg font-semibold text-slate-950">
              Explore GSIGN Workspace Plans
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              View live subscription tiers, agreement quotas, and enterprise options on our pricing page or reach out to our sales team.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onViewFullPricing}
                className="inline-flex h-9 items-center rounded-md bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
              >
                View Pricing
              </button>
              <button
                type="button"
                onClick={onContactSales}
                className="inline-flex h-9 items-center rounded-md border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 hover:bg-slate-50"
              >
                Contact Sales
              </button>
            </div>
          </div>
        )}

        {!loading && !loadFailed && (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan, index) => {
              const isEnterprise = isCustomEnterprisePlan(plan);
              const purchasable = isPlanPurchasable(plan);
              const highlighted = !isEnterprise && index === 1;
              const breakdown = getPlanBillingBreakdown(plan, billingCycle);
              const formattedPrice = formatInrAmount(breakdown.baseAmount);
              const featureList = Array.isArray(plan.features) ? plan.features.slice(0, 6) : [];

              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-2xl p-6 transition-all duration-200 hover:-translate-y-0.5 ${
                    highlighted
                      ? 'glass-panel-elevated ring-2 ring-brand-500/35'
                      : 'glass-panel'
                  }`}
                >
                  <div>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-slate-950">{plan.name}</h3>
                      {highlighted && (
                        <span className="rounded-full bg-brand-600 px-2.5 py-0.5 text-xs font-medium text-white">
                          Most Popular
                        </span>
                      )}
                    </div>

                    <div className="mb-5">
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-extrabold text-slate-950">
                          {isEnterprise ? 'Custom' : formattedPrice}
                        </span>
                        {!isEnterprise && (
                          <span className="text-sm text-slate-500">
                            {billingCycle === 'annual' ? '/year' : '/month'}
                          </span>
                        )}
                      </div>
                      {!isEnterprise && (
                        <div className="mt-2 space-y-1 text-xs text-slate-500">
                          <div>
                            Base: {formatInrAmount(plan.monthly_price)}/mo · {formatInrAmount(plan.annual_price)}/yr
                          </div>
                          <div>
                            + 18% GST: {formatInrAmount(breakdown.taxAmount)}
                          </div>
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            Total payable: {formatInrAmount(breakdown.totalAmount)}
                          </div>
                        </div>
                      )}
                    </div>

                    <ul className="space-y-2.5 text-sm text-slate-600">
                      {featureList.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <Check size={15} className="mt-0.5 shrink-0 text-emerald-600" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-2">
                    {isEnterprise ? (
                      <button
                        type="button"
                        onClick={onContactSales}
                        className="inline-flex h-9 w-full items-center justify-center rounded-md border border-slate-200 bg-white text-sm font-medium text-slate-900 shadow-sm transition-colors hover:bg-slate-50"
                      >
                        Contact Sales
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!purchasable}
                        onClick={() => onSelectPlan(plan.id, billingCycle)}
                        className={`inline-flex h-9 w-full items-center justify-center rounded-md text-sm font-medium transition-colors disabled:opacity-50 ${
                          highlighted
                            ? 'bg-brand-600 text-white shadow-sm hover:bg-brand-700'
                            : 'border border-slate-200 bg-white text-slate-900 shadow-sm hover:bg-slate-50'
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
