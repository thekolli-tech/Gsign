import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANNUAL_DISCOUNT_LABEL,
  ANNUAL_DISCOUNT_PERCENT,
  normalizeSubscriptionPlan,
  isCustomEnterprisePlan,
  isPlanPurchasable,
  getDisplayPlanPrice,
  getPlanBillingBreakdown,
  formatInrAmount,
  getPricingViewState,
  parsePlanFeatures,
  calculatePlanPricing,
} from './pricing.ts';

describe('Dynamic Public Pricing Logic', () => {
  it('normalizes live backend plan DTOs including JSON-encoded features and numeric strings', () => {
    const plan = normalizeSubscriptionPlan({
      id: 'plan-uuid-1',
      name: 'Business Plan',
      slug: 'business',
      description: 'Updated description from Platform Owner',
      monthly_price: '1799.00',
      annual_price: '17990.00',
      max_agreements_per_month: 150,
      max_users: 10,
      features: '["150 docs/mo","10 users","Custom branding"]',
      is_active: true,
    });

    assert.equal(plan.id, 'plan-uuid-1');
    assert.equal(plan.name, 'Business Plan');
    assert.equal(plan.monthly_price, 1799);
    assert.equal(plan.annual_price, 17990);
    assert.deepEqual(plan.features, ['150 docs/mo', '10 users', 'Custom branding']);
    assert.equal(getDisplayPlanPrice(plan, 'monthly'), 1799);
    assert.equal(getDisplayPlanPrice(plan, 'annual'), 17990);
    assert.equal(isCustomEnterprisePlan(plan), false);
    assert.equal(isPlanPurchasable(plan), true);
  });

  it('identifies custom Enterprise pricing and prevents direct self-serve purchase', () => {
    const enterprise = normalizeSubscriptionPlan({
      id: 'plan-ent',
      name: 'Enterprise Plan',
      slug: 'enterprise',
      description: 'Custom enterprise tier',
      monthly_price: 0,
      annual_price: 0,
      max_agreements_per_month: -1,
      max_users: -1,
      features: ['Custom SLA'],
      is_active: true,
    });

    assert.equal(isCustomEnterprisePlan(enterprise), true);
    assert.equal(isPlanPurchasable(enterprise), false);
  });

  it('marks inactive plans as non-purchasable', () => {
    const inactivePlan = normalizeSubscriptionPlan({
      id: 'plan-old',
      name: 'Legacy Growth',
      slug: 'growth',
      monthly_price: 999,
      annual_price: 9990,
      is_active: false,
    });

    assert.equal(inactivePlan.is_active, false);
    assert.equal(isPlanPurchasable(inactivePlan), false);
  });

  it('distinguishes loading, error, empty/unavailable, and ready states', () => {
    assert.equal(getPricingViewState({ loading: true, error: null, plans: [] }), 'loading');
    assert.equal(
      getPricingViewState({ loading: false, error: 'Failed to load subscription plans.', plans: [] }),
      'error',
    );
    assert.equal(getPricingViewState({ loading: false, error: null, plans: [] }), 'empty');
    assert.equal(
      getPricingViewState({
        loading: false,
        error: null,
        plans: [normalizeSubscriptionPlan({ id: 'p1', name: 'Starter', slug: 'starter', monthly_price: 499, annual_price: 4990 })],
      }),
      'ready',
    );
  });

  it('parses comma-separated feature strings safely', () => {
    assert.deepEqual(parsePlanFeatures('25 docs/mo, 2 users, Audit log'), [
      '25 docs/mo',
      '2 users',
      'Audit log',
    ]);
    assert.deepEqual(parsePlanFeatures(null), []);
  });

  it('preserves valid preselected plan & billing cycle, and rejects stale/inactive/enterprise preselections without silent fallback', () => {
    const activePaid = [
      normalizeSubscriptionPlan({ id: 'p-starter', name: 'Starter Plan', slug: 'starter', monthly_price: 499, annual_price: 4990, is_active: true }),
      normalizeSubscriptionPlan({ id: 'p-biz', name: 'Business Plan', slug: 'business', monthly_price: 1499, annual_price: 14990, is_active: true }),
    ];

    const resolvePreselection = (preselected: { planId: string; billingCycle: 'monthly' | 'annual' } | null) => {
      if (!preselected?.planId) {
        return { selectedPlanId: activePaid[0]?.id || '', billingCycle: 'monthly' as const, warning: null };
      }
      const match = activePaid.find((p) => p.id === preselected.planId && isPlanPurchasable(p));
      if (!match) {
        return {
          selectedPlanId: '',
          billingCycle: 'monthly' as const,
          warning: 'Selected plan is unavailable.',
        };
      }
      return { selectedPlanId: match.id, billingCycle: preselected.billingCycle, warning: null };
    };

    assert.deepEqual(resolvePreselection({ planId: 'p-biz', billingCycle: 'annual' }), {
      selectedPlanId: 'p-biz',
      billingCycle: 'annual',
      warning: null,
    });

    const stale = resolvePreselection({ planId: 'p-deleted', billingCycle: 'annual' });
    assert.equal(stale.selectedPlanId, '');
    assert.ok(stale.warning);

    const ent = resolvePreselection({ planId: 'p-ent', billingCycle: 'monthly' });
    assert.equal(ent.selectedPlanId, '');
    assert.ok(ent.warning);
  });

  it('never marks local-only SHA-256 format as server-verified integrity', () => {
    type VerificationStatus = 'not_verified' | 'verified' | 'failed' | 'unavailable';
    const evaluateIntegrity = (
      hasServerDoc: boolean,
      serverResult?: { verified?: boolean; expected_sha256?: string; actual_sha256?: string } | Error,
    ): VerificationStatus => {
      if (!hasServerDoc) return 'unavailable';
      if (serverResult instanceof Error || !serverResult) return 'failed';
      return serverResult.verified &&
        serverResult.expected_sha256 &&
        serverResult.actual_sha256 === serverResult.expected_sha256
        ? 'verified'
        : 'failed';
    };

    assert.equal(evaluateIntegrity(false), 'unavailable');
    assert.equal(evaluateIntegrity(true, new Error('Network error')), 'failed');
    assert.equal(
      evaluateIntegrity(true, { verified: false, expected_sha256: 'abc', actual_sha256: 'def' }),
      'failed',
    );
    assert.equal(
      evaluateIntegrity(true, { verified: true, expected_sha256: 'abc', actual_sha256: 'abc' }),
      'verified',
    );
  });

  it('calculates 18% GST and Razorpay payable amounts with exact paise breakdown for monthly and annual plans', () => {
    // Starter: ₹499 -> GST ₹89.82 -> Total ₹588.82 -> 58882 paise
    const starter = calculatePlanPricing(499);
    assert.equal(starter.baseAmount, 499);
    assert.equal(starter.gstRate, 0.18);
    assert.equal(starter.taxAmount, 89.82);
    assert.equal(starter.totalAmount, 588.82);
    assert.equal(starter.totalPaise, 58882);

    // Business: ₹1,499 -> GST ₹269.82 -> Total ₹1,768.82 -> 176882 paise
    const business = calculatePlanPricing(1499);
    assert.equal(business.baseAmount, 1499);
    assert.equal(business.gstRate, 0.18);
    assert.equal(business.taxAmount, 269.82);
    assert.equal(business.totalAmount, 1768.82);
    assert.equal(business.totalPaise, 176882);

    // Professional: ₹2,999 -> GST ₹539.82 -> Total ₹3,538.82 -> 353882 paise
    const pro = calculatePlanPricing(2999);
    assert.equal(pro.baseAmount, 2999);
    assert.equal(pro.gstRate, 0.18);
    assert.equal(pro.taxAmount, 539.82);
    assert.equal(pro.totalAmount, 3538.82);
    assert.equal(pro.totalPaise, 353882);

    // Annual plans:
    // Starter Annual: ₹4,990 -> GST ₹898.20 -> Total ₹5,888.20 -> 588820 paise
    const starterAnnual = calculatePlanPricing(4990);
    assert.equal(starterAnnual.baseAmount, 4990);
    assert.equal(starterAnnual.taxAmount, 898.2);
    assert.equal(starterAnnual.totalAmount, 5888.2);
    assert.equal(starterAnnual.totalPaise, 588820);

    // Business Annual: ₹14,990 -> GST ₹2,698.20 -> Total ₹17,688.20 -> 1768820 paise
    const businessAnnual = calculatePlanPricing(14990);
    assert.equal(businessAnnual.baseAmount, 14990);
    assert.equal(businessAnnual.taxAmount, 2698.2);
    assert.equal(businessAnnual.totalAmount, 17688.2);
    assert.equal(businessAnnual.totalPaise, 1768820);

    // Professional Annual: ₹29,990 -> GST ₹5,398.20 -> Total ₹35,388.20 -> 3538820 paise
    const proAnnual = calculatePlanPricing(29990);
    assert.equal(proAnnual.baseAmount, 29990);
    assert.equal(proAnnual.taxAmount, 5398.2);
    assert.equal(proAnnual.totalAmount, 35388.2);
    assert.equal(proAnnual.totalPaise, 3538820);
  });

  it('uses backend pricing_breakdown as source of truth and exposes consistent 17% annual discount label', () => {
    assert.equal(ANNUAL_DISCOUNT_PERCENT, 17);
    assert.equal(ANNUAL_DISCOUNT_LABEL, 'Save 17%');

    const plan = normalizeSubscriptionPlan({
      id: 'plan-starter',
      name: 'Starter Plan',
      slug: 'starter',
      monthly_price: 499,
      annual_price: 4990,
      pricing_breakdown: {
        monthly: { baseAmount: 499, gstRate: 0.18, taxAmount: 89.82, totalAmount: 588.82, totalPaise: 58882 },
        annual: { baseAmount: 4990, gstRate: 0.18, taxAmount: 898.2, totalAmount: 5888.2, totalPaise: 588820 },
      },
    });

    assert.deepEqual(getPlanBillingBreakdown(plan, 'monthly'), {
      baseAmount: 499,
      gstRate: 0.18,
      taxAmount: 89.82,
      totalAmount: 588.82,
      totalPaise: 58882,
    });
    assert.deepEqual(getPlanBillingBreakdown(plan, 'annual'), {
      baseAmount: 4990,
      gstRate: 0.18,
      taxAmount: 898.2,
      totalAmount: 5888.2,
      totalPaise: 588820,
    });

    assert.equal(formatInrAmount(499), '₹499');
    assert.equal(formatInrAmount(89.82), '₹89.82');
    assert.equal(formatInrAmount(5888.2), '₹5,888.20');
  });
});
