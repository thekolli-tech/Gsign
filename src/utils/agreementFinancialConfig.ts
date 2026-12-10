export interface AgreementFinancialProfile {
  key: 'offer' | 'nda' | 'service' | 'rental' | 'loan' | 'partnership' | 'general';
  sectionTitle: string;
  feeLabel: string;
  feePlaceholder: string;
  feeHelper: string;
  defaultFee: string;
  periodLabel: string;
  periodPlaceholder: string;
  defaultPeriod: string;
  defaultContent: string;
}

export function getAgreementFinancialProfile(
  templateType: string,
  typeSlug?: string,
): AgreementFinancialProfile {
  const combined = `${templateType || ''} ${typeSlug || ''}`.toLowerCase();

  if (
    combined.includes('offer') ||
    combined.includes('employ') ||
    combined.includes('intern') ||
    combined.includes('appoint')
  ) {
    return {
      key: 'offer',
      sectionTitle: 'Compensation & Probation Terms',
      feeLabel: 'Annual Compensation (CTC) (INR)',
      feePlaceholder: 'e.g. 600000',
      feeHelper: 'Enter annual CTC in INR (per annum), not monthly salary.',
      defaultFee: '600000',
      periodLabel: 'Probation / Effective Term',
      periodPlaceholder: 'e.g. 6 months probation',
      defaultPeriod: '6 months probation',
      defaultContent:
        'This offer is made to {{recipient_name}} for an annual compensation (CTC) of {{fee_amount}} per annum (Probation / Effective term: {{period}}). The recipient agrees to the terms and clauses set out in Schedule A.',
    };
  }

  if (
    combined.includes('nda') ||
    combined.includes('non-disclosure') ||
    combined.includes('confidential') ||
    combined.includes('non-compete')
  ) {
    return {
      key: 'nda',
      sectionTitle: 'Confidentiality Term & Damages',
      feeLabel: 'Liquidated Damages / Fee (Optional, INR)',
      feePlaceholder: '0 (standard NDA has no fee)',
      feeHelper: 'Leave as 0 for standard mutual or one-way confidentiality agreements.',
      defaultFee: '0',
      periodLabel: 'Confidentiality Term',
      periodPlaceholder: 'e.g. 3 years',
      defaultPeriod: '3 years',
      defaultContent:
        'This Non-Disclosure Agreement is entered into with {{recipient_name}} for a confidentiality term of {{period}}. Both parties agree to protect all proprietary and confidential information as set out in Schedule A.',
    };
  }

  if (
    combined.includes('rent') ||
    combined.includes('lease') ||
    combined.includes('tenancy') ||
    combined.includes('property')
  ) {
    return {
      key: 'rental',
      sectionTitle: 'Rent & Lease Term',
      feeLabel: 'Monthly Rent (INR)',
      feePlaceholder: 'e.g. 25000',
      feeHelper: 'Monthly rent payable under this lease or tenancy agreement.',
      defaultFee: '25000',
      periodLabel: 'Lease / Lock-in Term',
      periodPlaceholder: 'e.g. 11 months',
      defaultPeriod: '11 months',
      defaultContent:
        'This Lease Agreement is executed with {{recipient_name}} at a monthly rent of {{fee_amount}} for a lease term of {{period}}, subject to the property covenants and deposit terms in Schedule A.',
    };
  }

  if (
    combined.includes('loan') ||
    combined.includes('credit') ||
    combined.includes('promissory') ||
    combined.includes('financ')
  ) {
    return {
      key: 'loan',
      sectionTitle: 'Principal & Repayment Tenure',
      feeLabel: 'Principal Loan Amount (INR)',
      feePlaceholder: 'e.g. 500000',
      feeHelper: 'Total principal facility or loan amount in INR.',
      defaultFee: '500000',
      periodLabel: 'Repayment Tenure',
      periodPlaceholder: 'e.g. 24 months',
      defaultPeriod: '24 months',
      defaultContent:
        'This Loan Agreement is executed with {{recipient_name}} for a principal amount of {{fee_amount}} with a repayment tenure of {{period}}, subject to the interest and repayment schedule in Schedule A.',
    };
  }

  if (
    combined.includes('service') ||
    combined.includes('consult') ||
    combined.includes('vendor') ||
    combined.includes('freelance') ||
    combined.includes('retainer') ||
    combined.includes('msa') ||
    combined.includes('sla') ||
    combined.includes('contractor')
  ) {
    return {
      key: 'service',
      sectionTitle: 'Service Fee & Contract Term',
      feeLabel: 'Service Fee / Contract Value (INR)',
      feePlaceholder: 'e.g. 150000',
      feeHelper: 'Total contract value, milestone fee, or retainer in INR.',
      defaultFee: '150000',
      periodLabel: 'Service / Contract Term',
      periodPlaceholder: 'e.g. 12 months',
      defaultPeriod: '12 months',
      defaultContent:
        'This Service Agreement is entered into with {{recipient_name}} for a service fee of {{fee_amount}} over a contract term of {{period}}. Deliverables, milestones, and payment terms are set out in Schedule A.',
    };
  }

  if (
    combined.includes('partner') ||
    combined.includes('joint venture') ||
    combined.includes('invest') ||
    combined.includes('share') ||
    combined.includes('equity')
  ) {
    return {
      key: 'partnership',
      sectionTitle: 'Capital Contribution & Term',
      feeLabel: 'Capital / Investment Value (INR)',
      feePlaceholder: 'e.g. 1000000',
      feeHelper: 'Committed capital contribution, valuation, or investment amount in INR.',
      defaultFee: '1000000',
      periodLabel: 'Agreement Term',
      periodPlaceholder: 'e.g. 36 months',
      defaultPeriod: '36 months',
      defaultContent:
        'This Agreement is entered into with {{recipient_name}} reflecting a capital / investment value of {{fee_amount}} for an initial term of {{period}}, governed by the covenants in Schedule A.',
    };
  }

  return {
    key: 'general',
    sectionTitle: 'Commercial Consideration & Term',
    feeLabel: 'Contract Fee / Consideration (INR)',
    feePlaceholder: 'e.g. 50000 (or 0 if none)',
    feeHelper: 'Monetary consideration or fee for this agreement (enter 0 if non-monetary).',
    defaultFee: '0',
    periodLabel: 'Effective Term',
    periodPlaceholder: 'e.g. 12 months',
    defaultPeriod: '12 months',
    defaultContent:
      'This agreement is entered into with {{recipient_name}} for an effective term of {{period}} (Consideration: {{fee_amount}}). Both parties agree to the terms and clauses set out in Schedule A.',
  };
}
