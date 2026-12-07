import { NotFoundException } from '@nestjs/common';
import { DynamicBuilderService } from '../dynamic-builder.service';
import { getAgreementTypeSchema } from '../handbook-catalog';

function createBuilderWithTenantMock() {
  const storedDrafts = new Map<string, any>();
  const mockDb: any = {
    executeWithTenantContext: jest.fn(async (tenantId: string, fn: any) =>
      fn({
        query: jest.fn(async (sql: string, params: any[] = []) => {
          if (sql.includes('INSERT INTO agreement_builder_drafts')) {
            const row = {
              id: `draft-${storedDrafts.size + 1}`,
              tenant_id: tenantId,
              category_slug: params[2],
              type_slug: params[3],
              is_custom: params[4],
              custom_title: params[5],
              status: 'Draft',
              form_data: JSON.parse(params[11]),
              supporting_attachments: JSON.parse(params[12]),
              generated_content: params[13],
            };
            storedDrafts.set(row.id, row);
            return { rows: [row] };
          }
          if (sql.includes('SELECT * FROM agreement_builder_drafts')) {
            const draft = storedDrafts.get(params[0]);
            if (!draft || draft.tenant_id !== params[1]) return { rows: [] };
            return { rows: [draft] };
          }
          return { rows: [] };
        }),
      }),
    ),
  };
  const mockAgreementsService: any = {
    createAgreement: jest.fn(async () => ({ uuid: 'ag-1', id: 'AGR-1' })),
  };
  return new DynamicBuilderService(mockDb, mockAgreementsService);
}

const baseParties = (roleA: string, roleB: string) => [
  {
    role: roleA,
    entity_type: 'Company',
    legal_name: 'Gsign Technologies Pvt Ltd',
    email: 'legal@gsign.in',
    address: 'Indiranagar, Bengaluru 560038',
    company_cin: 'U72900KA2024PTC123456',
    authorised_rep_name: 'Arjun Mehta, Director',
    authority_source: 'Board Resolution',
  },
  {
    role: roleB,
    entity_type: 'Individual',
    legal_name: 'Priya Sharma',
    email: 'priya@example.com',
    address: 'Koramangala, Bengaluru 560034',
  },
];

const baseControl = (title: string) => ({
  document_title: title,
  reference_number: 'GS-2026-88',
  jurisdiction: 'India',
  state_name: 'Karnataka',
  language: 'English',
  effective_date: '2026-12-07',
  dispute_resolution: 'Arbitration (Arbitration & Conciliation Act, 1996)',
  dispute_city: 'Bengaluru',
  legal_review_confirmed: true,
});

describe('Structured High-Priority Agreement Templates (8 Types)', () => {
  it('1. Non-Disclosure Agreement (NDA): renders mutual/unilateral conditional clauses, survival, and missing placeholders', () => {
    const service = createBuilderWithTenantMock();
    const schema = getAgreementTypeSchema('non-disclosure-agreement-nda')!;
    const reqKeys = schema.sections
      .find((s) => s.id === 'handbook_terms')!
      .fields.filter((f) => f.required)
      .map((f) => f.key);

    const mutual = service.generateDraft({
      typeSlug: 'non-disclosure-agreement-nda',
      formData: {
        ...baseControl('Mutual Product Evaluation NDA'),
        parties: baseParties('Disclosing Party', 'Receiving Party'),
        [reqKeys[0]]: 'Gsign Technologies & Priya Sharma',
        [reqKeys[1]]: 'Evaluating enterprise e-sign API integration',
        [reqKeys[2]]: 'Source code, pricing sheets, and customer roadmaps',
        nda_mutuality: 'Mutual (Bilateral)',
        nda_survival_years: 5,
        nda_return_destruction_days: 10,
      },
    });

    expect(mutual.generatedContent).toContain('MUTUAL PRODUCT EVALUATION NDA');
    expect(mutual.generatedContent).toContain('RECITALS');
    expect(mutual.generatedContent).toContain('on a mutual basis');
    expect(mutual.generatedContent).toContain('Evaluating enterprise e-sign API integration');
    expect(mutual.generatedContent).toContain('survive termination/expiry for 5 years');
    expect(mutual.generatedContent).toContain('within 10 days');
    expect(mutual.generatedContent).toContain('JURISDICTION-SPECIFIC REVIEW NOTICE (Karnataka)');
    expect(mutual.generatedContent).toContain('[TO BE COMPLETED:');
    expect(mutual.generatedContent).not.toContain('SPECIFIC TERMS, OBLIGATIONS AND COVENANTS');

    const unilateral = service.generateDraft({
      typeSlug: 'non-disclosure-agreement-nda',
      formData: {
        ...baseControl('Unilateral Vendor NDA'),
        parties: baseParties('Disclosing Party', 'Receiving Party'),
        [reqKeys[0]]: 'Gsign Technologies -> Vendor',
        [reqKeys[1]]: 'Security audit',
        [reqKeys[2]]: 'Architecture diagrams',
        nda_mutuality: 'Unilateral (One-Way)',
      },
    });
    expect(unilateral.generatedContent).toContain('on a unilateral basis');
  });

  it('2. Employment Agreement: maps designation, probation conditional, compensation, IP assignment, and notice period', () => {
    const service = createBuilderWithTenantMock();
    const schema = getAgreementTypeSchema('employment-agreement')!;
    const reqKeys = schema.sections
      .find((s) => s.id === 'handbook_terms')!
      .fields.filter((f) => f.required)
      .map((f) => f.key);

    const withProbationAndIp = service.generateDraft({
      typeSlug: 'employment-agreement',
      formData: {
        ...baseControl('Senior Engineer Employment Agreement'),
        parties: baseParties('Employer', 'Employee'),
        [reqKeys[0]]: 'Gsign Technologies Pvt Ltd & Priya Sharma',
        [reqKeys[1]]: 'Principal Software Engineer, Bengaluru, reporting to CTO, starting 2027-01-02',
        [reqKeys[2]]: 'Full-time product engineering, 40 hrs/week',
        emp_probation_applicable: true,
        emp_probation_months: 6,
        emp_ip_assignment_applicable: true,
        emp_notice_period_days: 60,
        info_salary_benefits_deductions_and_payment_cycle: 'INR 28,00,000 per annum paid monthly less TDS & PF',
      },
    });

    expect(withProbationAndIp.generatedContent).toContain('SENIOR ENGINEER EMPLOYMENT AGREEMENT');
    expect(withProbationAndIp.generatedContent).toContain('Probationary Period: The Employee shall serve an initial probation period of 6 months');
    expect(withProbationAndIp.generatedContent).toContain('Work-Product & IP Assignment');
    expect(withProbationAndIp.generatedContent).toContain('Standard Notice Period: 60 days');
    expect(withProbationAndIp.generatedContent).toContain('Section 27 of the Indian Contract Act, 1872');

    const confirmedNoIp = service.generateDraft({
      typeSlug: 'employment-agreement',
      formData: {
        ...baseControl('Confirmed Executive Employment'),
        parties: baseParties('Employer', 'Employee'),
        [reqKeys[0]]: 'Verified',
        [reqKeys[1]]: 'VP Operations',
        [reqKeys[2]]: 'Operations leadership',
        emp_probation_applicable: false,
        emp_ip_assignment_applicable: false,
      },
    });
    expect(confirmedNoIp.generatedContent).toContain('Confirmed Appointment: Employment commences on a confirmed basis');
    expect(confirmedNoIp.generatedContent).toContain('No blanket IP assignment is selected');
  });

  it('3. Offer Letter: maps role, CTC summary, conditional background verification, and acceptance deadline', () => {
    const service = createBuilderWithTenantMock();
    const schema = getAgreementTypeSchema('offer-letter')!;
    const reqKeys = schema.sections
      .find((s) => s.id === 'handbook_terms')!
      .fields.filter((f) => f.required)
      .map((f) => f.key);

    const offer = service.generateDraft({
      typeSlug: 'offer-letter',
      formData: {
        ...baseControl('Employment Offer Letter — Product Lead'),
        parties: baseParties('Employer', 'Candidate'),
        [reqKeys[0]]: 'Gsign Technologies & Priya Sharma',
        [reqKeys[1]]: 'Product Lead, Bengaluru, DOJ 2027-01-15',
        [reqKeys[2]]: 'INR 24,00,000 fixed + 10% performance bonus',
        offer_background_check_required: true,
        offer_acceptance_deadline: '2026-12-20',
      },
    });

    expect(offer.generatedContent).toContain('EMPLOYMENT OFFER LETTER — PRODUCT LEAD');
    expect(offer.generatedContent).toContain('Background & Reference Verification');
    expect(offer.generatedContent).toContain('2026-12-20');
    expect(offer.generatedContent).toContain('CANDIDATE ACCEPTANCE:');
  });

  it('4. Appointment Letter: maps employee code, appointment posting, probation conditional, and notice', () => {
    const service = createBuilderWithTenantMock();
    const schema = getAgreementTypeSchema('appointment-letter')!;
    const reqKeys = schema.sections
      .find((s) => s.id === 'handbook_terms')!
      .fields.filter((f) => f.required)
      .map((f) => f.key);

    const appt = service.generateDraft({
      typeSlug: 'appointment-letter',
      formData: {
        ...baseControl('Appointment Letter — Legal Counsel'),
        parties: baseParties('Employer', 'Employee'),
        [reqKeys[0]]: 'Verified',
        [reqKeys[1]]: '2027-01-05, Legal Counsel, Bengaluru',
        [reqKeys[2]]: '3 months probation',
        appt_employee_code: 'EMP-2042',
        appt_probation_applicable: true,
        appt_probation_months: 3,
        appt_notice_period_days: 45,
      },
    });

    expect(appt.generatedContent).toContain('EMP-2042');
    expect(appt.generatedContent).toContain('Probation Period: 3 months');
    expect(appt.generatedContent).toContain('Applicable Notice Period: 45 days');
    expect(appt.generatedContent).toContain('EMPLOYEE ACKNOWLEDGEMENT:');
  });

  it('5. SaaS Subscription Agreement: maps fees, usage limits, SLA, auto-renewal conditional, and data export window', () => {
    const service = createBuilderWithTenantMock();
    const schema = getAgreementTypeSchema('saas-subscription-agreement')!;
    const reqKeys = schema.sections
      .find((s) => s.id === 'handbook_terms')!
      .fields.filter((f) => f.required)
      .map((f) => f.key);

    const saas = service.generateDraft({
      typeSlug: 'saas-subscription-agreement',
      formData: {
        ...baseControl('Enterprise SaaS Subscription Agreement'),
        parties: baseParties('SaaS Provider', 'Customer'),
        [reqKeys[0]]: 'Gsign & Acme Corp',
        [reqKeys[1]]: 'GSIGN Enterprise e-Sign Cloud, 12 months, 100 users',
        [reqKeys[2]]: 'INR 2,99,000 + 18% GST annually',
        saas_billing_cycle: 'Annual',
        saas_usage_limits: '100 seats, 50,000 envelopes/year',
        saas_sla_uptime_percent: 99.95,
        saas_support_tier: '24x7 Priority Support',
        saas_auto_renewal: true,
        saas_data_export_days: 45,
      },
    });

    expect(saas.generatedContent).toContain('ENTERPRISE SAAS SUBSCRIPTION AGREEMENT');
    expect(saas.generatedContent).toContain('100 seats, 50,000 envelopes/year');
    expect(saas.generatedContent).toContain('Target Uptime Commitment: 99.95%');
    expect(saas.generatedContent).toContain('Auto-Renewal: Unless either Party gives written notice');
    expect(saas.generatedContent).toContain('export for 45 days');
  });

  it('6. Data Processing Agreement (DPA): maps DPDP roles, breach SLA, conditional subprocessors & cross-border transfers', () => {
    const service = createBuilderWithTenantMock();
    const schema = getAgreementTypeSchema('data-processing-agreement-dpa')!;
    const reqKeys = schema.sections
      .find((s) => s.id === 'handbook_terms')!
      .fields.filter((f) => f.required)
      .map((f) => f.key);

    const dpa = service.generateDraft({
      typeSlug: 'data-processing-agreement-dpa',
      formData: {
        ...baseControl('DPDP Data Processing Agreement'),
        parties: baseParties('Data Fiduciary / Controller', 'Data Processor'),
        [reqKeys[0]]: 'Customer as Data Fiduciary, Gsign as Data Processor',
        [reqKeys[1]]: 'Hosting & audit trail storage for subscription duration',
        [reqKeys[2]]: 'Signatory names, emails, IP logs, and PDF documents',
        dpa_breach_notification_hours: 24,
        dpa_subprocessors_allowed: false,
        dpa_cross_border_applicable: true,
        dpa_retention_deletion_days: 15,
      },
    });

    expect(dpa.generatedContent).toContain('Digital Personal Data Protection Act, 2023');
    expect(dpa.generatedContent).toContain('no later than 24 hours');
    expect(dpa.generatedContent).toContain('Subprocessor Prohibition:');
    expect(dpa.generatedContent).toContain('Cross-Border Transfers:');
    expect(dpa.generatedContent).toContain('within 15 days');
  });

  it('7. Partnership Agreement: maps contributions, profit ratio, authority, withdrawal notice, and non-compete conditional', () => {
    const service = createBuilderWithTenantMock();
    const schema = getAgreementTypeSchema('partnership-agreement')!;
    const reqKeys = schema.sections
      .find((s) => s.id === 'handbook_terms')!
      .fields.filter((f) => f.required)
      .map((f) => f.key);

    const partnership = service.generateDraft({
      typeSlug: 'partnership-agreement',
      formData: {
        ...baseControl('Apex Advisory Partnership Deed'),
        parties: baseParties('Partner 1', 'Partner 2'),
        [reqKeys[0]]: 'Apex Legal & Tax Advisors, Bengaluru',
        [reqKeys[1]]: 'INR 10,00,000 each (50/50 capital)',
        [reqKeys[2]]: '50% Partner 1 / 50% Partner 2',
        part_withdrawal_notice_days: 90,
        part_non_compete_applicable: true,
      },
    });

    expect(partnership.generatedContent).toContain('APEX ADVISORY PARTNERSHIP DEED');
    expect(partnership.generatedContent).toContain('Indian Partnership Act, 1932');
    expect(partnership.generatedContent).toContain('50% Partner 1 / 50% Partner 2');
    expect(partnership.generatedContent).toContain('at least 90 days prior written notice');
    expect(partnership.generatedContent).toContain('Non-Compete Covenant:');
  });

  it('8. Shareholders Agreement: maps cap table, reserved matters, ROFR/tag/drag, pre-emption conditional, and deadlock', () => {
    const service = createBuilderWithTenantMock();
    const schema = getAgreementTypeSchema('shareholders-agreement')!;
    const reqKeys = schema.sections
      .find((s) => s.id === 'handbook_terms')!
      .fields.filter((f) => f.required)
      .map((f) => f.key);

    const sha = service.generateDraft({
      typeSlug: 'shareholders-agreement',
      formData: {
        ...baseControl('Series Seed Shareholders Agreement'),
        parties: baseParties('Company / Promoter', 'Shareholder / Investor'),
        [reqKeys[0]]: 'Gsign Technologies Pvt Ltd, Authorised Capital INR 1 Cr',
        [reqKeys[1]]: 'Promoters 80% Equity; Seed Investor 20% CCPS',
        [reqKeys[2]]: '3 Directors (2 Promoter, 1 Investor); Affirmative Vote on M&A',
        sha_pre_emption_applicable: false,
        sha_deadlock_mechanism: 'Buy-Sell / Russian Roulette Notice',
      },
    });

    expect(sha.generatedContent).toContain('SERIES SEED SHAREHOLDERS AGREEMENT');
    expect(sha.generatedContent).toContain('Articles of Association ("AoA")');
    expect(sha.generatedContent).toContain('Pre-Emption Waived / Custom Allocation:');
    expect(sha.generatedContent).toContain('Buy-Sell / Russian Roulette Notice');
    expect(sha.generatedContent).toContain('Companies Act, 2013');
  });

  it('enforces strict tenant isolation so drafts from one tenant never leak to another tenant', async () => {
    const service = createBuilderWithTenantMock();
    const saved = await service.saveDraft('tenant-alpha', 'user-1', {
      categorySlug: 'business-corporate',
      typeSlug: 'non-disclosure-agreement-nda',
      customTitle: 'Confidential Alpha NDA',
      formData: { document_title: 'Confidential Alpha NDA' },
    });

    const ownDraft = await service.getDraft('tenant-alpha', saved.id);
    expect(ownDraft.custom_title).toBe('Confidential Alpha NDA');

    await expect(service.getDraft('tenant-beta', saved.id)).rejects.toThrow(NotFoundException);
  });
});
