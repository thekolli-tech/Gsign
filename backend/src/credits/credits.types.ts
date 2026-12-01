import { calculatePlanPricing, PlanPricingBreakdown } from '../payments/payments.service';

export type DocumentCreditPackageCode = 'single' | 'starter_pack' | 'value_pack';

export interface DocumentCreditPackageDefinition {
  code: DocumentCreditPackageCode;
  name: string;
  credits: number;
  baseAmount: number;
  currency: 'INR';
  tagline: string;
  badge?: string;
}

export interface DocumentCreditPackageWithPricing extends DocumentCreditPackageDefinition {
  pricing: PlanPricingBreakdown;
  perCreditBaseAmount: number;
}

export const DOCUMENT_CREDIT_PACKAGES: Record<
  DocumentCreditPackageCode,
  DocumentCreditPackageDefinition
> = {
  single: {
    code: 'single',
    name: 'Single',
    credits: 1,
    baseAmount: 39,
    currency: 'INR',
    tagline: 'Quick top-up for one urgent agreement',
  },
  starter_pack: {
    code: 'starter_pack',
    name: 'Starter Pack',
    credits: 5,
    baseAmount: 179,
    currency: 'INR',
    tagline: 'Flexible pack for growing teams',
    badge: 'Popular',
  },
  value_pack: {
    code: 'value_pack',
    name: 'Value Pack',
    credits: 10,
    baseAmount: 289,
    currency: 'INR',
    tagline: 'Lowest cost per document credit',
    badge: 'Best Value',
  },
};

export function isValidCreditPackageCode(code: string): code is DocumentCreditPackageCode {
  return Object.prototype.hasOwnProperty.call(DOCUMENT_CREDIT_PACKAGES, code);
}

export function getCreditPackageWithPricing(
  code: DocumentCreditPackageCode,
): DocumentCreditPackageWithPricing {
  const pkg = DOCUMENT_CREDIT_PACKAGES[code];
  const pricing = calculatePlanPricing(pkg.baseAmount);
  return {
    ...pkg,
    pricing,
    perCreditBaseAmount: Math.round((pkg.baseAmount / pkg.credits) * 100) / 100,
  };
}

export function listCreditPackagesWithPricing(): DocumentCreditPackageWithPricing[] {
  return (['single', 'starter_pack', 'value_pack'] as DocumentCreditPackageCode[]).map(
    getCreditPackageWithPricing,
  );
}
