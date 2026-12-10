export type DynamicFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'currency'
  | 'date'
  | 'dropdown'
  | 'multi_select'
  | 'radio'
  | 'checkbox'
  | 'email'
  | 'phone'
  | 'address'
  | 'percentage'
  | 'repeatable'
  | 'party_block'
  | 'property_block'
  | 'document_upload'
  | 'signature_witness';

export interface VisibilityCondition {
  fieldKey: string;
  operator: 'equals' | 'not_equals' | 'truthy' | 'in';
  value?: any;
}

export interface DynamicFieldSchema {
  key: string;
  label: string;
  type: DynamicFieldType;
  required?: boolean;
  placeholder?: string;
  helpText?: string;
  defaultValue?: any;
  options?: string[];
  visibleWhen?: VisibilityCondition;
  /** For repeatable, party_block, or property_block fields */
  itemFields?: DynamicFieldSchema[];
  minItems?: number;
  maxItems?: number;
}

export interface DynamicSectionSchema {
  id: string;
  title: string;
  description?: string;
  fields: DynamicFieldSchema[];
}

export interface AgreementCategoryMeta {
  slug: string;
  order: number;
  name: string;
  description: string;
  isCustomCategory?: boolean;
}

export type ESignEligibility = 'eligible' | 'conditional_review' | 'excluded_by_it_act';

export interface AgreementTypeDefinition {
  slug: string;
  categorySlug: string;
  name: string;
  purpose: string;
  templateVersion: string;
  department: 'HR' | 'Legal' | 'Sales' | 'Operations' | 'Finance';
  requiresLegalReview: boolean;
  eSignEligibility: ESignEligibility;
  draftingNote: string;
  stampDutyNote: string;
  registrationNote: string;
  supportingDocuments: string[];
  /** Core handbook INFORMATION TO COLLECT checklist items */
  informationToCollect: string[];
  sections: DynamicSectionSchema[];
  isCustom?: boolean;
}

export const INDIAN_STATES_AND_UT = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi (NCT)',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu & Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

export const AGREEMENT_CATEGORIES: AgreementCategoryMeta[] = [
  {
    slug: 'basic-everyday',
    order: 1,
    name: '01. Basic & Everyday Agreements',
    description: 'Straightforward personal arrangements, debt acknowledgements, repayments, vehicle transfers, and movable property agreements.',
  },
  {
    slug: 'rental-lease',
    order: 2,
    name: '02. Rental, Lease & Accommodation Agreements',
    description: 'Residential, room, flatmate, PG, commercial shop, office, leave & license, deposit, renewal, and surrender agreements.',
  },
  {
    slug: 'personal-family',
    order: 3,
    name: '03. Personal, Family & Domestic Agreements',
    description: 'Living-together, family settlement, separation, marital property, parenting plans, and personal guarantees.',
  },
  {
    slug: 'business-corporate',
    order: 4,
    name: '04. Business & Corporate Agreements',
    description: 'NDAs, MoUs, partnerships, founders, shareholders, joint ventures, MSAs, SLAs, vendor, and franchise agreements.',
  },
  {
    slug: 'employment-hr',
    order: 5,
    name: '05. Employment, HR & Contractor Agreements',
    description: 'Employment contracts, offer/appointment letters, internships, freelancers, non-solicitation, and separation agreements.',
  },
  {
    slug: 'finance-lending',
    order: 6,
    name: '06. Finance, Lending & Investment Agreements',
    description: 'General, personal & business loans, investment agreements, promissory notes, guarantees, and debt settlements.',
  },
  {
    slug: 'property-real-estate',
    order: 7,
    name: '07. Property, Construction & Real Estate Agreements',
    description: 'Agreements to sell, sale deeds, immovable gift deeds, construction, interior renovation, and property management.',
  },
  {
    slug: 'technology-ip',
    order: 8,
    name: '08. Technology, Software, Data & IP Agreements',
    description: 'Software development, SaaS subscriptions, software licences, DPAs, API access, and technology maintenance agreements.',
  },
  {
    slug: 'sales-marketing',
    order: 9,
    name: '09. Sales, Marketing, Media & Commercial Growth',
    description: 'Sales, purchase, digital marketing, influencer/creator, affiliate/referral, and commission agreements.',
  },
  {
    slug: 'education-training',
    order: 10,
    name: '10. Education, Training & Professional Services',
    description: 'Student enrolment, corporate/institutional training services, and coaching/mentoring agreements.',
  },
  {
    slug: 'logistics-supply-chain',
    order: 11,
    name: '11. Logistics, Transport, Manufacturing & Supply Chain',
    description: 'Transportation, fleet management, contract manufacturing, and warehousing agreements.',
  },
  {
    slug: 'healthcare-hospitality-retail',
    order: 12,
    name: '12. Healthcare, Hospitality, Retail & Other Industries',
    description: 'Healthcare services, patient consent, hotel/accommodation services, event management, and retail vendor agreements.',
  },
  {
    slug: 'legal-declarations',
    order: 13,
    name: '13. Legal Declarations, Undertakings & Supporting Documents',
    description: 'Affidavits, undertakings, consent forms, authorisation letters, board resolutions, powers of attorney, and declarations.',
  },
  {
    slug: 'commercial-orders-billing',
    order: 14,
    name: '14. Commercial Orders, Procurement & Billing Documents',
    description: 'Work orders, purchase orders, and invoices/payment requests referencing governing commercial contracts.',
  },
  {
    slug: 'insurance-regulated',
    order: 15,
    name: '15. Insurance, Banking & Regulated Sector Documents',
    description: 'Sector-specific insurance settlement releases, escrow custody arrangements, and regulated compliance undertakings.',
  },
  {
    slug: 'custom',
    order: 16,
    name: 'Custom Agreement (Not Listed)',
    description: 'Create a bespoke agreement type not covered in the 15 standard handbook categories, with custom clauses and fields.',
    isCustomCategory: true,
  },
];

// Reusable field blocks shared across document types (no duplicate definitions)
function buildUniversalControlSection(defaultTitle: string): DynamicSectionSchema {
  return {
    id: 'document_control',
    title: 'Document Control & Jurisdiction',
    description: 'Universal document metadata, jurisdiction, and effective dates.',
    fields: [
      { key: 'document_title', label: 'Document Title', type: 'text', required: true, defaultValue: defaultTitle },
      { key: 'reference_number', label: 'Reference / Internal Code', type: 'text', placeholder: 'e.g. REF-2026-001' },
      { key: 'jurisdiction', label: 'Governing Jurisdiction', type: 'dropdown', required: true, defaultValue: 'India', options: ['India', 'International / Cross-Border'] },
      { key: 'state_name', label: 'State / Union Territory', type: 'dropdown', required: true, defaultValue: 'Karnataka', options: INDIAN_STATES_AND_UT },
      { key: 'language', label: 'Agreement Language', type: 'dropdown', required: true, defaultValue: 'English', options: ['English', 'Hindi', 'Telugu', 'Kannada', 'Tamil'] },
      { key: 'effective_date', label: 'Effective Date', type: 'date', required: true },
    ],
  };
}

function buildPartiesSection(roleALabel: string, roleBLabel: string): DynamicSectionSchema {
  return {
    id: 'parties',
    title: 'Parties & Legal Capacity',
    description: 'Add primary and additional parties. Company/LLP entities capture registration & authorised representative details.',
    fields: [
      {
        key: 'parties',
        label: 'Agreement Parties',
        type: 'party_block',
        required: true,
        minItems: 2,
        maxItems: 10,
        defaultValue: [
          { role: roleALabel, entity_type: 'Individual', legal_name: '', email: '', phone: '', address: '', id_tax_number: '', company_cin: '', authorised_rep_name: '', authority_source: 'Board Resolution' },
          { role: roleBLabel, entity_type: 'Individual', legal_name: '', email: '', phone: '', address: '', id_tax_number: '', company_cin: '', authorised_rep_name: '', authority_source: 'Board Resolution' },
        ],
        itemFields: [
          { key: 'role', label: 'Party Role', type: 'text', required: true },
          { key: 'entity_type', label: 'Legal Capacity / Entity Type', type: 'dropdown', required: true, options: ['Individual', 'Company', 'LLP', 'Partnership', 'Trust / Society', 'Proprietorship'] },
          { key: 'legal_name', label: 'Full Legal Name', type: 'text', required: true },
          { key: 'email', label: 'Email Address', type: 'email', required: true },
          { key: 'phone', label: 'Phone Number', type: 'phone' },
          { key: 'address', label: 'Registered / Residential Address', type: 'address', required: true },
          { key: 'id_tax_number', label: 'PAN / ID Reference (only where necessary)', type: 'text' },
          {
            key: 'company_cin',
            label: 'Company CIN / Registration No.',
            type: 'text',
            visibleWhen: { fieldKey: 'entity_type', operator: 'in', value: ['Company', 'LLP', 'Partnership', 'Trust / Society'] },
          },
          {
            key: 'authorised_rep_name',
            label: 'Authorised Representative Name & Designation',
            type: 'text',
            visibleWhen: { fieldKey: 'entity_type', operator: 'in', value: ['Company', 'LLP', 'Partnership', 'Trust / Society'] },
          },
          {
            key: 'authority_source',
            label: 'Authority Source',
            type: 'dropdown',
            options: ['Board Resolution', 'Power of Attorney', 'Partner Authorisation', 'Letter of Delegation'],
            visibleWhen: { fieldKey: 'entity_type', operator: 'in', value: ['Company', 'LLP', 'Partnership', 'Trust / Society'] },
          },
        ],
      },
    ],
  };
}

function buildExecutionSection(witnessDefault = false): DynamicSectionSchema {
  return {
    id: 'execution_safeguards',
    title: 'Execution, Witnesses & Legal Safeguards',
    description: 'Configure witness requirements, governing law venue, and dispute resolution.',
    fields: [
      { key: 'dispute_resolution', label: 'Dispute Resolution Mechanism', type: 'radio', required: true, defaultValue: 'Courts of competent jurisdiction', options: ['Courts of competent jurisdiction', 'Arbitration (Arbitration & Conciliation Act, 1996)', 'Mediation followed by Arbitration'] },
      { key: 'dispute_city', label: 'Seat / Exclusive Jurisdiction City', type: 'text', required: true, defaultValue: 'Bengaluru' },
      { key: 'witness_required', label: 'Witness Attestation Required', type: 'checkbox', defaultValue: witnessDefault },
      {
        key: 'witnesses',
        label: 'Witness Details & Signature Blocks',
        type: 'signature_witness',
        minItems: 1,
        maxItems: 4,
        visibleWhen: { fieldKey: 'witness_required', operator: 'truthy' },
        itemFields: [
          { key: 'witness_name', label: 'Witness Full Name', type: 'text', required: true },
          { key: 'witness_contact', label: 'Witness Email / Phone', type: 'text' },
          { key: 'witness_address', label: 'Witness Address', type: 'address' },
        ],
      },
      { key: 'legal_review_confirmed', label: 'I acknowledge this draft requires jurisdiction, stamp duty, and legal review before execution.', type: 'checkbox', required: true, defaultValue: false },
    ],
  };
}

function slugifyFieldKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function inferFieldType(bullet: string): DynamicFieldType {
  const b = bullet.toLowerCase();
  const isCompositeClause =
    b.includes(',') ||
    b.includes('/') ||
    b.includes(' and ') ||
    b.includes('summary') ||
    b.includes('structure') ||
    b.includes('schedule') ||
    b.includes('details') ||
    b.includes('rules') ||
    b.includes('terms') ||
    b.includes('clauses') ||
    b.includes('conditions') ||
    b.includes('obligations');

  if (b.includes('rent escalation') || b.includes('percentage') || b.includes('commission rate')) {
    return isCompositeClause ? 'text' : 'percentage';
  }
  if (
    !isCompositeClause &&
    (/\bamount\b/.test(b) ||
      /\brent\b/.test(b) ||
      /\bfee\b/.test(b) ||
      /\bsalary\b/.test(b) ||
      /\bprice\b/.test(b) ||
      /\bdeposit\b/.test(b) ||
      /\bstipend\b/.test(b) ||
      /\bbudget\b/.test(b) ||
      /\bconsideration\b/.test(b) ||
      /\bvaluation\b/.test(b))
  ) {
    return 'currency';
  }
  if (!isCompositeClause && (/\bdate\b/.test(b) || /\bdeadline\b/.test(b))) {
    return 'date';
  }
  if (!isCompositeClause && (/\baddress\b/.test(b) || /\bpremises\b/.test(b) || /\bproperty schedule\b/.test(b))) {
    return 'address';
  }
  if (
    isCompositeClause ||
    b.includes('scope') ||
    b.includes('duties') ||
    b.includes('obligations') ||
    b.includes('responsibilities') ||
    b.includes('definition') ||
    b.includes('exclusions') ||
    b.includes('deliverables') ||
    b.includes('statements') ||
    b.includes('resolution text') ||
    b.includes('description')
  ) {
    return 'textarea';
  }
  return 'text';
}

function buildInfoFieldsFromChecklist(items: string[]): DynamicFieldSchema[] {
  const filtered = items.filter((item) => {
    const low = item.toLowerCase();
    return !low.startsWith('signatures') && !low.includes('full legal names');
  });
  return filtered.map((item) => ({
    key: `info_${slugifyFieldKey(item)}`,
    label: item,
    type: inferFieldType(item),
    required: filtered.indexOf(item) < 3,
    placeholder: `Enter ${item.toLowerCase()}`,
  }));
}

interface RawHandbookSeed {
  slug: string;
  categorySlug: string;
  name: string;
  purpose: string;
  department: 'HR' | 'Legal' | 'Sales' | 'Operations' | 'Finance';
  requiresLegalReview?: boolean;
  eSignEligibility?: ESignEligibility;
  stampDutyNote?: string;
  registrationNote?: string;
  draftingNote: string;
  supportingDocuments: string[];
  informationToCollect: string[];
  roleA?: string;
  roleB?: string;
  witnessDefault?: boolean;
  extraSections?: DynamicSectionSchema[];
}

function buildTypeDefinition(seed: RawHandbookSeed): AgreementTypeDefinition {
  const sections: DynamicSectionSchema[] = [
    buildUniversalControlSection(seed.name),
    buildPartiesSection(seed.roleA || 'First Party', seed.roleB || 'Second Party'),
    ...(seed.extraSections || []),
    {
      id: 'handbook_terms',
      title: `${seed.name} — Core Terms & Obligations`,
      description: 'Document-specific terms derived directly from the GSIGN Handbook INFORMATION TO COLLECT checklist.',
      fields: buildInfoFieldsFromChecklist(seed.informationToCollect),
    },
    buildExecutionSection(Boolean(seed.witnessDefault)),
  ];

  return {
    slug: seed.slug,
    categorySlug: seed.categorySlug,
    name: seed.name,
    purpose: seed.purpose,
    templateVersion: '1.0',
    department: seed.department,
    requiresLegalReview: seed.requiresLegalReview ?? true,
    eSignEligibility: seed.eSignEligibility || 'eligible',
    draftingNote: seed.draftingNote,
    stampDutyNote:
      seed.stampDutyNote ||
      'Verify applicable state stamp duty (e-stamping/stamp paper) based on instrument type, consideration, and state.',
    registrationNote:
      seed.registrationNote ||
      'Check Registration Act, 1908 and state rules to confirm whether compulsory registration or attestation applies.',
    supportingDocuments: seed.supportingDocuments,
    informationToCollect: seed.informationToCollect,
    sections,
  };
}

// Detailed conditional sections for key handbook patterns (Rental, Loan, NDA, Employment, Property, Software, Repeatable Milestones)
const RENTAL_COMMERCIAL_CONDITIONAL_SECTION: DynamicSectionSchema = {
  id: 'rental_financial_property',
  title: 'Property Schedule, Rent, Deposit & Conditional Terms',
  fields: [
    {
      key: 'properties',
      label: 'Leased / Rented Property Schedule',
      type: 'property_block',
      required: true,
      minItems: 1,
      maxItems: 5,
      defaultValue: [{ property_address: '', unit_number: '', area_sqft: '', permitted_use: 'Residential', inventory_summary: '' }],
      itemFields: [
        { key: 'property_address', label: 'Complete Property Address', type: 'address', required: true },
        { key: 'unit_number', label: 'Unit / Flat / Shop No.', type: 'text' },
        { key: 'area_sqft', label: 'Carpet / Built-up Area (sq. ft.)', type: 'number' },
        { key: 'permitted_use', label: 'Permitted Use', type: 'dropdown', options: ['Residential', 'Commercial Retail', 'Office', 'Shared / Co-living'] },
        { key: 'inventory_summary', label: 'Fixtures, Furniture & Meter Readings', type: 'textarea' },
      ],
    },
    { key: 'monthly_rent', label: 'Monthly Rent / Licence Fee', type: 'currency', required: true },
    { key: 'rent_due_date', label: 'Monthly Due Date (Day of Month)', type: 'number', required: true, defaultValue: 5 },
    { key: 'has_security_deposit', label: 'Security Deposit Applicable', type: 'checkbox', defaultValue: true },
    {
      key: 'security_deposit_amount',
      label: 'Security Deposit Amount',
      type: 'currency',
      required: true,
      visibleWhen: { fieldKey: 'has_security_deposit', operator: 'truthy' },
    },
    {
      key: 'deposit_refund_days',
      label: 'Deposit Refund Deadline (Days after Handover)',
      type: 'number',
      defaultValue: 30,
      visibleWhen: { fieldKey: 'has_security_deposit', operator: 'truthy' },
    },
    {
      key: 'deposit_deduction_rules',
      label: 'Permitted Deposit Deductions',
      type: 'textarea',
      defaultValue: 'Unpaid rent, utility arrears, and verified structural/fixture damage beyond normal wear and tear.',
      visibleWhen: { fieldKey: 'has_security_deposit', operator: 'truthy' },
    },
    { key: 'rent_escalation_applicable', label: 'Rent Escalation Clause Applicable', type: 'checkbox', defaultValue: false },
    {
      key: 'rent_escalation_percent',
      label: 'Escalation Percentage (%)',
      type: 'percentage',
      visibleWhen: { fieldKey: 'rent_escalation_applicable', operator: 'truthy' },
    },
    { key: 'lock_in_applicable', label: 'Lock-In Period Applicable', type: 'checkbox', defaultValue: false },
    {
      key: 'lock_in_months',
      label: 'Lock-In Duration (Months)',
      type: 'number',
      visibleWhen: { fieldKey: 'lock_in_applicable', operator: 'truthy' },
    },
    { key: 'notice_period_days', label: 'Termination Notice Period (Days)', type: 'number', required: true, defaultValue: 30 },
  ],
};

const LOAN_CONDITIONAL_SECTION: DynamicSectionSchema = {
  id: 'loan_terms_conditional',
  title: 'Loan Principal, Interest, Repayment & Guarantor',
  fields: [
    { key: 'principal_amount', label: 'Principal Loan Amount', type: 'currency', required: true },
    { key: 'disbursement_date', label: 'Disbursement Date', type: 'date', required: true },
    { key: 'interest_bearing', label: 'Interest-Bearing Loan', type: 'checkbox', defaultValue: true },
    {
      key: 'interest_rate_percent',
      label: 'Annual Interest Rate (%)',
      type: 'percentage',
      required: true,
      visibleWhen: { fieldKey: 'interest_bearing', operator: 'truthy' },
    },
    {
      key: 'interest_calculation_method',
      label: 'Interest Calculation Method',
      type: 'dropdown',
      options: ['Simple Interest', 'Reducing Balance (Monthly)', 'Fixed Flat Rate', 'Floating Benchmark-Linked'],
      visibleWhen: { fieldKey: 'interest_bearing', operator: 'truthy' },
    },
    {
      key: 'repayment_milestones',
      label: 'Repayment Instalment Schedule',
      type: 'repeatable',
      minItems: 1,
      maxItems: 24,
      defaultValue: [{ instalment_label: 'Instalment 1', due_date: '', amount: '' }],
      itemFields: [
        { key: 'instalment_label', label: 'Instalment / Milestone', type: 'text', required: true },
        { key: 'due_date', label: 'Due Date', type: 'date', required: true },
        { key: 'amount', label: 'Amount', type: 'currency', required: true },
      ],
    },
    { key: 'guarantor_required', label: 'Guarantor / Surety Required', type: 'checkbox', defaultValue: false },
    {
      key: 'guarantor_name',
      label: 'Guarantor Full Legal Name',
      type: 'text',
      required: true,
      visibleWhen: { fieldKey: 'guarantor_required', operator: 'truthy' },
    },
    {
      key: 'guarantor_address',
      label: 'Guarantor Address & Contact',
      type: 'address',
      visibleWhen: { fieldKey: 'guarantor_required', operator: 'truthy' },
    },
    {
      key: 'guarantor_liability_cap',
      label: 'Maximum Guaranteed Liability Cap',
      type: 'currency',
      visibleWhen: { fieldKey: 'guarantor_required', operator: 'truthy' },
    },
  ],
};

const MILESTONES_PAYMENT_SECTION: DynamicSectionSchema = {
  id: 'commercial_milestones',
  title: 'Commercial Fees & Payment Milestones',
  fields: [
    { key: 'total_contract_value', label: 'Total Contract Price / Fee', type: 'currency', required: true },
    { key: 'taxes_treatment', label: 'GST / Tax Treatment', type: 'dropdown', options: ['Exclusive of GST', 'Inclusive of GST', 'Not Applicable'], defaultValue: 'Exclusive of GST' },
    {
      key: 'payment_milestones',
      label: 'Payment Milestones',
      type: 'repeatable',
      minItems: 1,
      maxItems: 20,
      defaultValue: [{ milestone_name: 'Kickoff / Advance', deliverable: '', due_date: '', amount: '' }],
      itemFields: [
        { key: 'milestone_name', label: 'Milestone Title', type: 'text', required: true },
        { key: 'deliverable', label: 'Deliverable / Trigger', type: 'text' },
        { key: 'due_date', label: 'Target Date', type: 'date' },
        { key: 'amount', label: 'Milestone Amount', type: 'currency', required: true },
      ],
    },
  ],
};

const PROPERTY_CONVEYANCE_SECTION: DynamicSectionSchema = {
  id: 'property_schedule_section',
  title: 'Immovable Property Schedule & Consideration',
  fields: [
    {
      key: 'properties',
      label: 'Property Schedule & Identifiers',
      type: 'property_block',
      required: true,
      minItems: 1,
      maxItems: 5,
      defaultValue: [{ property_address: '', survey_khata_no: '', area_sqft: '', boundaries: '' }],
      itemFields: [
        { key: 'property_address', label: 'Complete Property Address', type: 'address', required: true },
        { key: 'survey_khata_no', label: 'Survey / Khata / Municipal PID No.', type: 'text', required: true },
        { key: 'area_sqft', label: 'Area & Measurements', type: 'text', required: true },
        { key: 'boundaries', label: 'Four-Side Boundaries (N/S/E/W)', type: 'textarea', required: true },
      ],
    },
    { key: 'sale_consideration', label: 'Total Consideration / Value', type: 'currency' },
    {
      key: 'payment_milestones',
      label: 'Consideration Payment Milestones',
      type: 'repeatable',
      minItems: 1,
      maxItems: 12,
      defaultValue: [{ stage: 'Booking / Advance', due_date: '', amount: '' }],
      itemFields: [
        { key: 'stage', label: 'Payment Stage', type: 'text', required: true },
        { key: 'due_date', label: 'Date', type: 'date' },
        { key: 'amount', label: 'Amount', type: 'currency', required: true },
      ],
    },
  ],
};

// Conditional structured sections for the 8 high-priority agreement templates
const NDA_CONDITIONAL_SECTION: DynamicSectionSchema = {
  id: 'nda_conditional_terms',
  title: 'NDA Structure & Survival Controls',
  fields: [
    { key: 'nda_mutuality', label: 'NDA Structure', type: 'radio', defaultValue: 'Mutual (Bilateral)', options: ['Mutual (Bilateral)', 'Unilateral (One-Way)'] },
    { key: 'nda_survival_years', label: 'Confidentiality Survival Period (Years)', type: 'number', defaultValue: 3 },
    { key: 'nda_return_destruction_days', label: 'Return / Destruction Deadline (Days)', type: 'number', defaultValue: 15 },
  ],
};

const EMPLOYMENT_CONDITIONAL_SECTION: DynamicSectionSchema = {
  id: 'employment_conditional_terms',
  title: 'Probation, IP & Notice Controls',
  fields: [
    { key: 'emp_probation_applicable', label: 'Probation Period Applicable', type: 'checkbox', defaultValue: true },
    { key: 'emp_probation_months', label: 'Probation Duration (Months)', type: 'number', defaultValue: 6, visibleWhen: { fieldKey: 'emp_probation_applicable', operator: 'truthy' } },
    { key: 'emp_ip_assignment_applicable', label: 'Include Work-Product IP Assignment Clause', type: 'checkbox', defaultValue: true },
    { key: 'emp_notice_period_days', label: 'Notice Period (Days)', type: 'number', defaultValue: 30 },
  ],
};

const OFFER_LETTER_CONDITIONAL_SECTION: DynamicSectionSchema = {
  id: 'offer_conditional_terms',
  title: 'Offer Verification & Validity Controls',
  fields: [
    { key: 'offer_background_check_required', label: 'Offer Conditional on Background Verification', type: 'checkbox', defaultValue: true },
    { key: 'offer_acceptance_deadline', label: 'Offer Acceptance Deadline', type: 'date' },
  ],
};

const APPOINTMENT_LETTER_CONDITIONAL_SECTION: DynamicSectionSchema = {
  id: 'appointment_conditional_terms',
  title: 'Appointment Probation & Notice Controls',
  fields: [
    { key: 'appt_employee_code', label: 'Employee ID / Code (if assigned)', type: 'text' },
    { key: 'appt_probation_applicable', label: 'Probation Period Applicable', type: 'checkbox', defaultValue: true },
    { key: 'appt_probation_months', label: 'Probation Duration (Months)', type: 'number', defaultValue: 6, visibleWhen: { fieldKey: 'appt_probation_applicable', operator: 'truthy' } },
    { key: 'appt_notice_period_days', label: 'Notice Period (Days)', type: 'number', defaultValue: 30 },
  ],
};

const SAAS_CONDITIONAL_SECTION: DynamicSectionSchema = {
  id: 'saas_conditional_terms',
  title: 'SaaS Commercial, SLA & Data Export Controls',
  fields: [
    { key: 'saas_billing_cycle', label: 'Billing Cycle', type: 'dropdown', defaultValue: 'Annual', options: ['Monthly', 'Quarterly', 'Annual', 'Custom'] },
    { key: 'saas_usage_limits', label: 'Usage Limits (Seats / API Calls / Storage)', type: 'text' },
    { key: 'saas_sla_uptime_percent', label: 'Target Uptime SLA (%)', type: 'percentage', defaultValue: 99.9 },
    { key: 'saas_support_tier', label: 'Support Tier', type: 'dropdown', defaultValue: 'Business Hours Support', options: ['Standard Email Support', 'Business Hours Support', '24x7 Priority Support'] },
    { key: 'saas_auto_renewal', label: 'Automatic Renewal Applicable', type: 'checkbox', defaultValue: false },
    { key: 'saas_data_export_days', label: 'Post-Termination Data Export Window (Days)', type: 'number', defaultValue: 30 },
  ],
};

const DPA_CONDITIONAL_SECTION: DynamicSectionSchema = {
  id: 'dpa_conditional_terms',
  title: 'DPA Breach, Subprocessor & Cross-Border Controls',
  fields: [
    { key: 'dpa_breach_notification_hours', label: 'Breach Notification SLA (Hours)', type: 'number', defaultValue: 48 },
    { key: 'dpa_subprocessors_allowed', label: 'Authorise Subprocessors (with Flow-Down)', type: 'checkbox', defaultValue: true },
    { key: 'dpa_cross_border_applicable', label: 'Cross-Border Data Transfers Applicable', type: 'checkbox', defaultValue: false },
    { key: 'dpa_retention_deletion_days', label: 'Post-Termination Deletion Deadline (Days)', type: 'number', defaultValue: 30 },
  ],
};

const PARTNERSHIP_CONDITIONAL_SECTION: DynamicSectionSchema = {
  id: 'partnership_conditional_terms',
  title: 'Partnership Exit & Non-Compete Controls',
  fields: [
    { key: 'part_withdrawal_notice_days', label: 'Partner Withdrawal Notice (Days)', type: 'number', defaultValue: 60 },
    { key: 'part_non_compete_applicable', label: 'Include Active-Partnership Non-Compete Clause', type: 'checkbox', defaultValue: true },
  ],
};

const SHAREHOLDERS_CONDITIONAL_SECTION: DynamicSectionSchema = {
  id: 'shareholders_conditional_terms',
  title: 'Shareholder Pre-Emption & Deadlock Controls',
  fields: [
    { key: 'sha_pre_emption_applicable', label: 'Pro-Rata Pre-Emption Rights Applicable', type: 'checkbox', defaultValue: true },
    { key: 'sha_deadlock_mechanism', label: 'Deadlock Resolution Mechanism', type: 'dropdown', defaultValue: 'Executive Escalation followed by Mediation/Arbitration', options: ['Executive Escalation followed by Mediation/Arbitration', 'Casting Vote / Independent Chairperson', 'Buy-Sell / Russian Roulette Notice', 'Expert Valuation Exit'] },
  ],
};

const HANDBOOK_SEEDS: RawHandbookSeed[] = [
  // 01. Basic & Everyday Agreements (8)
  {
    slug: 'simple-personal-agreement',
    categorySlug: 'basic-everyday',
    name: 'Simple Personal Agreement',
    purpose: 'Records a straightforward arrangement between individuals.',
    department: 'Operations',
    draftingNote: 'Avoid vague promises. State measurable duties, dates and what happens if a party does not perform.',
    supportingDocuments: ['Identity and address proof where identity verification is needed', 'Schedules, quotations or other documents referred to in the agreement'],
    informationToCollect: ['Full legal names and addresses of all parties', 'Purpose and scope of the arrangement', "Each party's responsibilities and deliverables", 'Payment or consideration, if any', 'Start date, duration and completion date', 'Conditions, deadlines and consequences of breach', 'Termination, dispute resolution and governing law', 'Signatures, dates and witness details where appropriate'],
    witnessDefault: false,
  },
  {
    slug: 'acknowledgement-of-debt',
    categorySlug: 'basic-everyday',
    name: 'Acknowledgement of Debt',
    purpose: 'Records that a person acknowledges an amount owed.',
    department: 'Finance',
    roleA: 'Creditor',
    roleB: 'Debtor',
    draftingNote: 'Do not use this as a substitute for a properly structured loan agreement where lending terms are extensive.',
    supportingDocuments: ['Loan records, invoices, bank transfer proof or account statement'],
    informationToCollect: ['Creditor and debtor legal names and addresses', 'Amount owed, currency and date debt arose', 'Reason or transaction creating the debt', 'Any interest, fees and calculation method', 'Repayment due date or instalment schedule', 'Payment method and account details, if included', 'Consequences of default and any security', 'Signatures and date'],
    extraSections: [LOAN_CONDITIONAL_SECTION],
  },
  {
    slug: 'repayment-agreement',
    categorySlug: 'basic-everyday',
    name: 'Repayment Agreement',
    purpose: 'Sets out how an existing debt will be repaid.',
    department: 'Finance',
    roleA: 'Creditor',
    roleB: 'Debtor',
    draftingNote: 'Specify whether the arrangement replaces, varies or supplements the original debt terms.',
    supportingDocuments: ['Original loan/debt document', 'Balance statement and payment schedule'],
    informationToCollect: ['Creditor and debtor details', 'Original debt amount and outstanding balance', 'Acknowledgement of liability and any disputed amount', 'Instalment amount, frequency and due dates', 'Interest, late charges and allocation of payments', 'Prepayment rights and payment instructions', 'Default, cure period and enforcement rights', 'Any guarantor or security details', 'Signatures'],
    extraSections: [LOAN_CONDITIONAL_SECTION],
  },
  {
    slug: 'household-expense-sharing-agreement',
    categorySlug: 'basic-everyday',
    name: 'Household Expense-Sharing Agreement',
    purpose: 'Allocates shared household costs among occupants.',
    department: 'Operations',
    roleA: 'Primary Occupant',
    roleB: 'Co-Occupant',
    draftingNote: 'Clarify that this document does not grant a tenancy or subletting right unless legally intended and permitted.',
    supportingDocuments: ['Copy of head lease or landlord consent where relevant', 'Inventory or move-in condition report'],
    informationToCollect: ['Names of occupants and premises address', 'Rent share and deposit contribution', 'Utilities, internet, groceries and common expenses', 'Payment dates and reimbursement process', 'Use of common areas and house rules', 'Guests, pets, cleanliness and maintenance', 'Move-out notice and deposit settlement', 'Dispute process and signatures'],
  },
  {
    slug: 'personal-property-sale-agreement',
    categorySlug: 'basic-everyday',
    name: 'Personal Property Sale Agreement',
    purpose: 'Documents sale of movable personal property.',
    department: 'Sales',
    roleA: 'Seller',
    roleB: 'Buyer',
    draftingNote: 'For goods, regulated goods or vehicles, add applicable transfer and compliance documents.',
    supportingDocuments: ['Proof of ownership', 'Inspection report, photographs or receipt'],
    informationToCollect: ['Seller and buyer details', 'Description, make/model, serial number and condition', 'Ownership and authority to sell', 'Sale price, taxes and payment method', 'Delivery date, location and transfer of risk', "Inspection, warranties or 'as-is' terms where lawful", 'Known defects and included accessories', 'Default, cancellation and signatures'],
  },
  {
    slug: 'vehicle-sale-agreement',
    categorySlug: 'basic-everyday',
    name: 'Vehicle Sale Agreement',
    purpose: 'Records transfer of a vehicle between seller and buyer.',
    department: 'Operations',
    roleA: 'Seller',
    roleB: 'Buyer',
    witnessDefault: true,
    draftingNote: 'The agreement alone does not complete statutory vehicle ownership transfer. Complete the prescribed RTO process.',
    supportingDocuments: ['RC, insurance, PUC, tax/fitness records as applicable', 'Loan NOC/hypothecation termination where applicable', 'Delivery note and payment receipt'],
    informationToCollect: ['Seller and buyer names, addresses and identity details', 'Vehicle registration number, make, model, year and chassis/engine numbers', 'Odometer reading and condition', 'Sale price, payment proof and handover date/time', 'Ownership declaration and disclosure of liens/loans', 'Insurance, tax, fitness and pollution certificate status', 'Responsibility for challans, taxes and liabilities before/after handover', 'RTO transfer obligations and deadlines', 'Signatures and witness details'],
  },
  {
    slug: 'vehicle-rental-agreement',
    categorySlug: 'basic-everyday',
    name: 'Vehicle Rental Agreement',
    purpose: 'Allows temporary use of a vehicle for agreed charges.',
    department: 'Operations',
    roleA: 'Vehicle Owner',
    roleB: 'Renter',
    draftingNote: 'Confirm commercial-use, insurance and permit requirements before offering a template.',
    supportingDocuments: ['Registration, insurance and fitness documents', 'Driver licence verification', 'Vehicle condition photographs'],
    informationToCollect: ['Owner and renter details', 'Vehicle identification and condition report', 'Rental period, permitted use and geographic limits', 'Rent, deposit, mileage limits and extra charges', 'Fuel, tolls, parking, maintenance and repairs', 'Insurance coverage, excess/deductible and accident procedure', 'Authorised drivers and licence details', 'Late return, damage, theft and termination terms', 'Handover/return checklist and signatures'],
  },
  {
    slug: 'gift-agreement-movable-property',
    categorySlug: 'basic-everyday',
    name: 'Gift Agreement for Movable Property',
    purpose: 'Documents a voluntary transfer without payment.',
    department: 'Legal',
    roleA: 'Donor',
    roleB: 'Donee',
    draftingNote: 'Gifts of immovable property and certain other assets have distinct statutory formalities; do not use this simple form for them.',
    supportingDocuments: ['Proof of ownership', 'Delivery or transfer evidence'],
    informationToCollect: ['Donor and donee details', 'Clear description of gifted property', "Donor's ownership and capacity", 'Statement that transfer is voluntary and without consideration', 'Acceptance by donee', 'Delivery/transfer date and method', 'Conditions, if any, and signatures'],
  },

  // 02. Rental, Lease & Accommodation Agreements (12)
  {
    slug: 'basic-house-rental-agreement',
    categorySlug: 'rental-lease',
    name: 'Basic House Rental Agreement',
    purpose: 'Sets the core terms for renting a residential house or flat.',
    department: 'Operations',
    roleA: 'Landlord',
    roleB: 'Tenant',
    witnessDefault: true,
    draftingNote: 'State-specific stamp duty and registration rules apply. An 11-month term is not a universal exemption from registration. Do not preselect an 11-month term as a legal workaround.',
    supportingDocuments: ['Landlord ownership proof or authority/POA', 'Tenant/landlord identity and address proof where appropriate', 'Property inventory and condition photographs', 'Payment receipt for deposit/advance', 'Society or owner consent if required'],
    informationToCollect: ['Landlord and tenant full legal names, addresses and contact details', 'Identity details as lawfully required', 'Complete property address, unit number, area and permitted residential use', 'Tenancy commencement and end date', 'Monthly rent, due date, payment method and late-payment terms', 'Security deposit, receipt, deductions and refund deadline', 'Maintenance charges, utilities, society charges and who pays each', 'Rent escalation, if any, and calculation/date', 'Lock-in period, if any, and early-exit consequences', 'Notice period and renewal process', 'Repairs, painting, fixtures, alterations and access/inspection rules', 'Occupancy limits, guests, pets, subletting and nuisance rules', 'Handover condition, inventory, keys and meter readings', 'Default, termination, dispute resolution and governing law', 'Signatures of landlord, tenant(s), witnesses and date'],
    extraSections: [RENTAL_COMMERCIAL_CONDITIONAL_SECTION],
  },
  {
    slug: 'residential-lease-agreement',
    categorySlug: 'rental-lease',
    name: 'Residential Lease Agreement',
    purpose: 'Creates a residential lease with defined possession and lease obligations.',
    department: 'Legal',
    roleA: 'Lessor',
    roleB: 'Lessee',
    eSignEligibility: 'conditional_review',
    witnessDefault: true,
    draftingNote: 'Use local counsel to determine whether registration is mandatory and the appropriate instrument (Registration Act s.17(1)(d) for leases > 1 year).',
    supportingDocuments: ['Title/authority documents', 'Property schedule and floor plan if useful', 'Inventory/condition report', 'Approvals or consents where required'],
    informationToCollect: ['Lessor and lessee details and authority', 'Detailed premises description and permitted use', 'Lease term, possession date and renewal option', 'Rent, escalation, taxes and payment schedule', 'Security deposit/bank guarantee and adjustment rules', 'Repairs split: structural, routine and tenant-caused damage', 'Insurance, utilities, society charges and property taxes', 'Alterations, fixtures, subletting and assignment', 'Inspection/access rights and notice', 'Breach, cure period, termination and repossession process', 'Holdover, handback, dispute and jurisdiction clauses', 'Execution, stamp duty and registration details'],
    extraSections: [RENTAL_COMMERCIAL_CONDITIONAL_SECTION],
  },
  {
    slug: 'room-rental-agreement',
    categorySlug: 'rental-lease',
    name: 'Room Rental Agreement',
    purpose: 'Covers letting an individual room, often within an occupied property.',
    department: 'Operations',
    roleA: 'Owner / Head Tenant',
    roleB: 'Room Occupant',
    draftingNote: 'Confirm that the person granting occupancy has legal authority to do so.',
    supportingDocuments: ['Head lease and permission to sublet, if applicable', 'Room inventory and condition report'],
    informationToCollect: ['Owner/head tenant and room occupant details', 'Full property address and exact room identification', 'Exclusive room rights and shared facilities', 'Term, rent, deposit and payment dates', 'Utilities and shared cost formula', 'House rules, guests, quiet hours and cleanliness', 'Access, keys, repairs and privacy', 'Subletting, replacement occupant and notice', 'Deposit deductions, move-out inspection and signatures'],
    extraSections: [RENTAL_COMMERCIAL_CONDITIONAL_SECTION],
  },
  {
    slug: 'flatmate-roommate-agreement',
    categorySlug: 'rental-lease',
    name: 'Flatmate / Roommate Agreement',
    purpose: 'Allocates responsibilities among co-occupants.',
    department: 'Operations',
    roleA: 'Primary Leaseholder',
    roleB: 'Flatmate / Co-Occupant',
    draftingNote: "This private arrangement may not alter the landlord's rights under the main lease.",
    supportingDocuments: ['Copy of head lease', 'Landlord consent where needed', 'Inventory and payment records'],
    informationToCollect: ["All flatmates' names and contact details", 'Premises and primary leaseholder details', 'Rent/deposit split and payment responsibility', 'Utility and household expense allocation', 'Room allocation and common-area rules', 'Guests, pets, smoking, noise and cleaning', 'Damage, shared purchases and replacement flatmates', 'Move-out notice and deposit reconciliation', 'Signatures'],
  },
  {
    slug: 'paying-guest-pg-agreement',
    categorySlug: 'rental-lease',
    name: 'Paying Guest (PG) Agreement',
    purpose: 'Sets occupancy and services for a paying guest.',
    department: 'Operations',
    roleA: 'PG Operator / Owner',
    roleB: 'Paying Guest / Occupant',
    draftingNote: 'Check local police verification, establishment, fire and municipal requirements where applicable.',
    supportingDocuments: ['Identity/occupant verification records as legally permitted', 'Room inventory and rules sheet', 'Receipts'],
    informationToCollect: ['Operator/owner and occupant details', 'Premises, room/bed allocation and occupancy dates', 'Monthly fee and included services/meals', 'Deposit, deductions, refund and payment dates', 'Electricity, laundry, housekeeping, Wi-Fi and other charges', 'House rules, visitor policy, timings and safety rules', 'Personal belongings and liability limits', 'Maintenance, complaint process and emergency contacts', 'Notice, termination and refund process', 'Signatures'],
    extraSections: [RENTAL_COMMERCIAL_CONDITIONAL_SECTION],
  },
  {
    slug: 'commercial-shop-rental-agreement',
    categorySlug: 'rental-lease',
    name: 'Commercial Shop Rental Agreement',
    purpose: 'Lets premises for retail or commercial business use.',
    department: 'Legal',
    roleA: 'Lessor / Landlord',
    roleB: 'Lessee / Tenant',
    eSignEligibility: 'conditional_review',
    witnessDefault: true,
    draftingNote: 'Commercial leases often require detailed tax, licensing, fit-out and registration review.',
    supportingDocuments: ['Title/authority proof', 'Entity incorporation/authorisation documents', 'Floor plan and possession report', 'Required licences/consents'],
    informationToCollect: ['Lessor/lessee legal names and entity authority', 'Premises address, carpet/built-up area and boundaries', 'Permitted business activity and licences', 'Term, possession, rent-free fit-out period and renewal', 'Rent, escalation, deposit, GST/tax treatment and payment', 'CAM/maintenance, utilities, property tax and repairs', 'Signage, fit-outs, alterations and reinstatement', 'Operating hours, access, parking and common areas', 'Compliance, fire safety, insurance and indemnities', 'Assignment, subletting, lock-in, default and termination', 'Handover, dispute forum, stamp duty and registration'],
    extraSections: [RENTAL_COMMERCIAL_CONDITIONAL_SECTION],
  },
  {
    slug: 'office-rental-agreement',
    categorySlug: 'rental-lease',
    name: 'Office Rental Agreement',
    purpose: 'Covers leasing office premises for business operations.',
    department: 'Legal',
    roleA: 'Lessor',
    roleB: 'Lessee',
    eSignEligibility: 'conditional_review',
    witnessDefault: true,
    draftingNote: 'Address GST registration, trade licence and other business registration permissions separately.',
    supportingDocuments: ['Entity authorisation', 'Premises plan', 'Inventory and access-card list', 'Building rules and service schedule'],
    informationToCollect: ['Parties and authorised signatories', 'Office suite, area, parking and common facilities', 'Permitted office use and occupancy', 'Term, possession, fit-out and renewal', 'Rent, deposit, escalation, CAM and utilities', 'Internet, power backup, access cards and security', 'Repairs, HVAC, furniture and equipment', 'Signage, alterations and reinstatement', 'Insurance, compliance, data/security access', 'Default, termination, handback and registration'],
    extraSections: [RENTAL_COMMERCIAL_CONDITIONAL_SECTION],
  },
  {
    slug: 'short-term-rental-agreement',
    categorySlug: 'rental-lease',
    name: 'Short-Term Rental Agreement',
    purpose: 'Covers temporary residential stays for a defined period.',
    department: 'Operations',
    roleA: 'Host',
    roleB: 'Guest',
    draftingNote: 'Check local lodging, tourism, police and tax rules. This is not a substitute for a hotel compliance framework.',
    supportingDocuments: ['Property authority', 'Guest verification as legally required', 'Condition/inventory checklist'],
    informationToCollect: ['Host and guest identity/contact details', 'Property and room description', 'Check-in/check-out dates and times', 'Total fee, taxes, deposit and cancellation policy', 'Included facilities and occupancy limit', 'House rules, visitor and pet policy', 'Damage reporting and security arrangements', 'Cleaning, utilities and extra charges', 'Liability, emergency contact and dispute terms', 'Signatures/booking acceptance'],
  },
  {
    slug: 'leave-and-license-agreement',
    categorySlug: 'rental-lease',
    name: 'Leave and License Agreement',
    purpose: 'Grants permission to occupy premises without intending a lease, subject to applicable law.',
    department: 'Legal',
    roleA: 'Licensor',
    roleB: 'Licensee',
    eSignEligibility: 'conditional_review',
    witnessDefault: true,
    draftingNote: 'Legal character depends on substance, not title alone. State-specific registration and stamp rules must be checked.',
    supportingDocuments: ['Title/authority proof', 'Property schedule', 'Inventory/condition report'],
    informationToCollect: ['Licensor/licensee details and authority', 'Premises description and permitted purpose', 'Licence period and commencement', 'Licence fee, due date, deposit and refund', 'Utilities, maintenance and service charges', 'No-transfer/no-subletting terms', 'Access, repairs, use restrictions and property care', 'Termination, revocation, overstay and handback', 'Dispute resolution, stamp duty and registration', 'Signatures and witnesses'],
    extraSections: [RENTAL_COMMERCIAL_CONDITIONAL_SECTION],
  },
  {
    slug: 'security-deposit-agreement-receipt',
    categorySlug: 'rental-lease',
    name: 'Security Deposit Agreement / Receipt',
    purpose: 'Documents deposit amount, custody and repayment terms.',
    department: 'Finance',
    roleA: 'Holder / Landlord',
    roleB: 'Depositor / Tenant',
    draftingNote: 'Avoid conflicting terms with the main rental agreement.',
    supportingDocuments: ['Bank transfer receipt or payment proof', 'Underlying rental/lease agreement'],
    informationToCollect: ['Parties and underlying tenancy/contract reference', 'Amount, date, mode and receipt number', 'Purpose and whether refundable/interest-bearing', 'Permitted deductions and evidence required', 'Inspection and reconciliation process', 'Refund deadline and payment method', 'Treatment on renewal/transfer/termination', 'Signatures'],
  },
  {
    slug: 'rent-renewal-extension-agreement',
    categorySlug: 'rental-lease',
    name: 'Rent Renewal / Extension Agreement',
    purpose: 'Extends or revises an existing rental arrangement.',
    department: 'Operations',
    roleA: 'Landlord',
    roleB: 'Tenant',
    draftingNote: 'Clearly identify every variation; do not rely on an informal message where formal execution is required.',
    supportingDocuments: ['Original signed agreement', 'Updated identity/authority documents if changed'],
    informationToCollect: ['Original agreement date and parties', 'Premises description', 'New term and effective date', 'Revised rent/escalation and deposit adjustment', 'Changes to maintenance or other clauses', 'Clauses that remain unchanged', 'Execution and stamp/registration treatment'],
  },
  {
    slug: 'rental-termination-surrender-agreement',
    categorySlug: 'rental-lease',
    name: 'Rental Termination / Surrender Agreement',
    purpose: 'Records agreed end of tenancy and handover.',
    department: 'Operations',
    roleA: 'Landlord',
    roleB: 'Tenant',
    draftingNote: 'Do not use a broad release to waive claims that parties have not knowingly settled.',
    supportingDocuments: ['Original agreement', 'Inspection report, photographs and meter readings', 'Payment/refund proof'],
    informationToCollect: ['Original agreement reference', 'Parties and premises', 'Termination/surrender date', 'Vacant possession and key handover', 'Final rent, utilities and other dues', 'Inspection, damage and deductions', 'Deposit refund amount/date', 'Release of claims, subject to stated exceptions', 'Meter readings, inventory and signatures'],
  },

  // 03. Personal, Family & Domestic Agreements (6)
  {
    slug: 'cohabitation-living-together-agreement',
    categorySlug: 'personal-family',
    name: 'Cohabitation / Living-Together Agreement',
    purpose: 'Sets practical financial and property arrangements for adults sharing a home.',
    department: 'Legal',
    draftingNote: 'Do not assume this agreement can override statutory family, maintenance, inheritance or property rights.',
    supportingDocuments: ['Property/lease documents', 'Asset list if needed'],
    informationToCollect: ["Parties' identities and shared address", 'Ownership/tenancy status', 'Rent, bills and household cost allocation', 'Ownership of personal and jointly purchased assets', 'Privacy, guests, pets and household responsibilities', 'Handling of shared accounts or liabilities', 'Move-out, notice and property division process', 'Dispute resolution and signatures'],
  },
  {
    slug: 'family-settlement-agreement',
    categorySlug: 'personal-family',
    name: 'Family Settlement Agreement',
    purpose: 'Records settlement of defined family/property disputes.',
    department: 'Legal',
    eSignEligibility: 'conditional_review',
    witnessDefault: true,
    draftingNote: 'High legal sensitivity: obtain lawyer review. Transfers of immovable property may require a registered instrument.',
    supportingDocuments: ['Title deeds, revenue records and asset schedules', 'Family tree/legal heir records where relevant', 'Valuations and prior orders'],
    informationToCollect: ['All family members/claimants and legal capacity', 'Relationship and background facts', 'Assets, liabilities and disputed claims', 'Agreed allocation, payments or transfers', 'Timelines, conditions and possession', 'Representations, releases and future cooperation', 'Default and dispute mechanism', 'Execution and required registration/stamp formalities'],
  },
  {
    slug: 'separation-agreement',
    categorySlug: 'personal-family',
    name: 'Separation Agreement',
    purpose: 'Records agreed arrangements during separation, where legally permissible.',
    department: 'Legal',
    eSignEligibility: 'conditional_review',
    draftingNote: 'A private agreement cannot displace court powers or statutory protections, particularly concerning children.',
    supportingDocuments: ['Financial statements and asset/debt schedules', 'Existing court orders or agreements'],
    informationToCollect: ['Parties and marriage details if relevant', 'Date of separation and factual background', 'Residence and household expenses', 'Property, debts and financial disclosures', 'Maintenance/support arrangements', 'Child arrangements, if applicable and lawful', 'Insurance, taxes and future obligations', 'Review, dispute resolution and signatures'],
  },
  {
    slug: 'prenuptial-marital-property-agreement',
    categorySlug: 'personal-family',
    name: 'Prenuptial / Marital Property Agreement',
    purpose: 'Attempts to record intended financial/property arrangements before or during marriage.',
    department: 'Legal',
    eSignEligibility: 'conditional_review',
    draftingNote: 'Enforceability and legal treatment in India are complex and context-dependent. Do not present as universally enforceable.',
    supportingDocuments: ['Asset/liability schedules', 'Valuations and independent advice acknowledgements'],
    informationToCollect: ["Parties' identities and intended marriage details", 'Full financial disclosure', 'Separate and jointly owned assets and debts', 'Treatment of future income, gifts and inheritances', 'Business interests and liabilities', 'Applicable law and independent legal advice records', 'Execution timing and voluntariness'],
  },
  {
    slug: 'child-related-parenting-plan',
    categorySlug: 'personal-family',
    name: 'Child-Related Parenting Plan',
    purpose: 'Records proposed parenting, contact and expense arrangements.',
    department: 'Legal',
    roleA: 'Parent / Guardian 1',
    roleB: 'Parent / Guardian 2',
    eSignEligibility: 'conditional_review',
    draftingNote: 'Best interests of the child and court orders prevail. Use as a planning document unless reviewed and formalised appropriately.',
    supportingDocuments: ['Existing court orders', 'School/medical logistics where appropriate'],
    informationToCollect: ['Parents/guardians and child details', 'Residence and parenting schedule', 'Schooling, healthcare and decision-making', 'Travel, holidays and communication', 'Expenses and support arrangements', 'Emergency contacts and dispute process'],
  },
  {
    slug: 'personal-guarantee-agreement',
    categorySlug: 'personal-family',
    name: 'Personal Guarantee Agreement',
    purpose: "A person promises to answer for another party's specified obligation.",
    department: 'Finance',
    roleA: 'Creditor',
    roleB: 'Personal Guarantor',
    witnessDefault: true,
    draftingNote: 'Clearly define whether liability is capped, continuing, joint or several; obtain independent advice for guarantors.',
    supportingDocuments: ['Underlying loan/contract', 'Guarantor identity and authority documents'],
    informationToCollect: ['Creditor, principal debtor and guarantor details', 'Underlying transaction and guaranteed obligations', 'Maximum liability and duration', 'Continuing or limited guarantee scope', 'Demand and notice procedure', 'Variation, release and termination', 'Indemnity, governing law and signatures'],
  },

  // 04. Business & Corporate Agreements (10)
  {
    slug: 'non-disclosure-agreement-nda',
    categorySlug: 'business-corporate',
    name: 'Non-Disclosure Agreement (NDA)',
    purpose: 'Protects confidential information disclosed for a defined purpose.',
    department: 'Legal',
    roleA: 'Disclosing Party',
    roleB: 'Receiving Party',
    draftingNote: 'A confidentiality clause should not unlawfully restrict protected disclosures or statutory rights.',
    supportingDocuments: ['Project brief or disclosure schedule if needed'],
    informationToCollect: ['Disclosing and receiving parties', 'Purpose and permitted use', 'Definition and examples of confidential information', 'Exclusions: public, already known, independently developed, lawfully received', 'Permitted recipients and safeguards', 'Compelled disclosure procedure', 'Term and survival period', 'Return/destruction of information', 'No licence/no obligation to proceed', 'Remedies, jurisdiction and signatures'],
    extraSections: [NDA_CONDITIONAL_SECTION],
  },
  {
    slug: 'memorandum-of-understanding-mou',
    categorySlug: 'business-corporate',
    name: 'Memorandum of Understanding (MoU)',
    purpose: 'Records proposed collaboration or agreed principles.',
    department: 'Legal',
    draftingNote: "State expressly which clauses are binding. The label 'MoU' does not decide legal effect.",
    supportingDocuments: ['Project plan, budgets and authority resolutions'],
    informationToCollect: ['Parties and authorised representatives', 'Background and objectives', 'Scope, roles and deliverables', 'Contributions, costs and resources', 'Milestones and governance', 'Confidentiality and IP ownership', 'Binding vs non-binding provisions expressly identified', 'Term, exit and dispute resolution', 'Signatures'],
    extraSections: [MILESTONES_PAYMENT_SECTION],
  },
  {
    slug: 'partnership-agreement',
    categorySlug: 'business-corporate',
    name: 'Partnership Agreement',
    purpose: 'Defines the relationship among partners carrying on a business.',
    department: 'Legal',
    roleA: 'Partner 1',
    roleB: 'Partner 2',
    witnessDefault: true,
    draftingNote: 'Review under the Indian Partnership Act and applicable state requirements. Consider whether an LLP/company is more suitable.',
    supportingDocuments: ['Identity/address proof', 'Capital contribution schedule', 'Firm registration/tax documents as applicable'],
    informationToCollect: ['Firm name, business, principal place and commencement', 'Partner identities, capital and contributions', 'Profit/loss sharing ratio', 'Roles, authority and decision thresholds', 'Banking, accounting, audit and drawings', 'Admission, retirement, death and expulsion', 'Non-compete/confidentiality subject to law', 'Dispute resolution, dissolution and asset distribution', 'Execution and registration particulars'],
    extraSections: [PARTNERSHIP_CONDITIONAL_SECTION],
  },
  {
    slug: 'founders-agreement',
    categorySlug: 'business-corporate',
    name: 'Founders Agreement',
    purpose: 'Allocates founder roles, equity and decision-making in a new venture.',
    department: 'Legal',
    roleA: 'Founder 1',
    roleB: 'Founder 2',
    draftingNote: 'Align with Companies Act requirements, articles, shareholder documents and tax advice.',
    supportingDocuments: ['Cap table', 'IP/invention schedule', 'Board/shareholder approvals when company exists'],
    informationToCollect: ['Founder identities and roles', 'Equity split, vesting and cliff', 'IP assignment and prior inventions', 'Capital, expenses and compensation', 'Decision rights and reserved matters', 'Confidentiality and lawful restrictive covenants', 'Founder departure, disability and death', 'Deadlock and dispute process', 'Relationship with company constitutional documents'],
  },
  {
    slug: 'shareholders-agreement',
    categorySlug: 'business-corporate',
    name: 'Shareholders Agreement',
    purpose: 'Sets rights and obligations among shareholders.',
    department: 'Legal',
    roleA: 'Company / Promoter',
    roleB: 'Shareholder / Investor',
    draftingNote: 'Ensure consistency with the Companies Act, articles and required filings. Contractual terms cannot override mandatory law.',
    supportingDocuments: ['Current cap table', 'Articles of Association', 'Board/shareholder approvals'],
    informationToCollect: ['Company details and share capital', 'Shareholders, holdings and classes', 'Board composition and reserved matters', 'Information and inspection rights', 'Transfer restrictions, ROFR, tag/drag rights', 'Pre-emption and dilution', 'Dividends and exit', 'Deadlock, default and dispute resolution', 'Confidentiality and execution'],
    extraSections: [SHAREHOLDERS_CONDITIONAL_SECTION],
  },
  {
    slug: 'joint-venture-agreement',
    categorySlug: 'business-corporate',
    name: 'Joint Venture Agreement',
    purpose: 'Creates a contractual or incorporated joint venture.',
    department: 'Legal',
    roleA: 'JV Partner 1',
    roleB: 'JV Partner 2',
    draftingNote: 'Cross-border JVs require foreign investment, competition, tax and sectoral regulatory review.',
    supportingDocuments: ['Business plan', 'Valuation and contribution schedules', 'Approvals and corporate authorisations'],
    informationToCollect: ['Parties, objectives and territory', 'Structure, ownership and contributions', 'Governance, board and reserved matters', 'Business plan, funding and budgets', 'IP, technology and data rights', 'Profit distribution and transfer pricing where relevant', 'Compliance, audit and reporting', 'Deadlock, change of control, exit and winding up', 'Dispute resolution and signatures'],
  },
  {
    slug: 'master-service-agreement-msa',
    categorySlug: 'business-corporate',
    name: 'Master Service Agreement (MSA)',
    purpose: 'Sets umbrella terms for multiple service engagements.',
    department: 'Legal',
    roleA: 'Customer',
    roleB: 'Service Provider',
    draftingNote: 'Keep each SOW consistent with the MSA and define precedence if documents conflict.',
    supportingDocuments: ['SOW template', 'Service description and rate card', 'Security/privacy schedules'],
    informationToCollect: ['Customer/provider legal details', 'Services framework and statement-of-work process', 'Fees, taxes, invoicing and payment', 'Acceptance, change control and service levels', 'IP ownership/licensing', 'Confidentiality, privacy and security', 'Warranties, indemnities and liability caps', 'Subcontracting and personnel', 'Term, termination and transition assistance', 'Governing law and dispute process'],
    extraSections: [MILESTONES_PAYMENT_SECTION],
  },
  {
    slug: 'service-level-agreement-sla',
    categorySlug: 'business-corporate',
    name: 'Service Level Agreement (SLA)',
    purpose: 'Defines measurable service performance and remedies.',
    department: 'Operations',
    roleA: 'Customer',
    roleB: 'Service Provider',
    draftingNote: 'Use objective definitions and specify how metrics are measured.',
    supportingDocuments: ['Support matrix', 'Service architecture and measurement definitions'],
    informationToCollect: ['Service scope and service hours', 'Availability/uptime calculation and exclusions', 'Response and resolution targets by severity', 'Support channels and escalation matrix', 'Maintenance windows and incident reporting', 'Measurement, reporting and audit', 'Service credits/remedies', 'Customer dependencies and exclusions', 'Review, termination and signatures'],
  },
  {
    slug: 'vendor-supplier-agreement',
    categorySlug: 'business-corporate',
    name: 'Vendor / Supplier Agreement',
    purpose: 'Controls procurement of goods or services.',
    department: 'Operations',
    roleA: 'Buyer',
    roleB: 'Vendor / Supplier',
    draftingNote: 'Include sector-specific product, safety and labour compliance where applicable.',
    supportingDocuments: ['Vendor onboarding/KYC documents', 'Specifications and purchase orders', 'Tax and bank details'],
    informationToCollect: ['Buyer/supplier legal identities and authorised signatories', 'Goods/services, specifications and quantities', 'Pricing, taxes, payment and credit terms', 'Purchase order and delivery process', 'Inspection, acceptance and rejection', 'Warranties, replacements and recalls', 'Quality, safety and compliance standards', 'Confidentiality, IP and data protection', 'Indemnity, liability, insurance', 'Term, termination and dispute terms'],
    extraSections: [MILESTONES_PAYMENT_SECTION],
  },
  {
    slug: 'franchise-agreement',
    categorySlug: 'business-corporate',
    name: 'Franchise Agreement',
    purpose: 'Allows a franchisee to operate using a brand and business system.',
    department: 'Sales',
    roleA: 'Franchisor',
    roleB: 'Franchisee',
    draftingNote: 'Review competition, consumer, IP, tax and local business laws; do not promise guaranteed returns.',
    supportingDocuments: ['Operations manual', 'Brand/IP registrations', 'Financial disclosures and site documents'],
    informationToCollect: ['Franchisor/franchisee identities and territory', 'Licensed marks, know-how and operating system', 'Initial fee, royalties and marketing contributions', 'Training, support and supply obligations', 'Site approval and fit-out', 'Quality standards and audits', 'Advertising and brand controls', 'Confidentiality and IP protection', 'Renewal, transfer, default and termination', 'Post-termination debranding and dispute terms'],
  },

  // 05. Employment, HR & Contractor Agreements (7)
  {
    slug: 'employment-agreement',
    categorySlug: 'employment-hr',
    name: 'Employment Agreement',
    purpose: 'Defines employment terms between employer and employee.',
    department: 'HR',
    roleA: 'Employer',
    roleB: 'Employee',
    draftingNote: 'Align with applicable central and state labour laws, wage rules, social security and standing orders.',
    supportingDocuments: ['Offer approval', 'Role description', 'Policy acknowledgements', 'Identity/payroll/tax onboarding documents as lawfully required'],
    informationToCollect: ['Employer legal entity and employee identity/address', 'Designation, reporting line, work location and start date', 'Duties, working hours and probation', 'Salary, benefits, deductions and payment cycle', 'Leave, holidays and attendance', 'Confidentiality, IP and data/security duties', 'Policies, conduct and disciplinary process', 'Notice, termination and final settlement', 'Dispute, governing law and signatures'],
    extraSections: [EMPLOYMENT_CONDITIONAL_SECTION],
  },
  {
    slug: 'offer-letter',
    categorySlug: 'employment-hr',
    name: 'Offer Letter',
    purpose: 'Communicates a conditional or final offer of employment.',
    department: 'HR',
    roleA: 'Employer',
    roleB: 'Candidate',
    draftingNote: 'Avoid including terms that conflict with the final employment agreement.',
    supportingDocuments: ['Approved compensation and role requisition'],
    informationToCollect: ['Employer and candidate details', 'Role, location, reporting manager and proposed start date', 'Compensation structure and benefits summary', 'Conditions precedent/background checks', 'Offer validity and acceptance deadline', 'Documents required before joining', 'Authorised signature and candidate acceptance'],
    extraSections: [OFFER_LETTER_CONDITIONAL_SECTION],
  },
  {
    slug: 'appointment-letter',
    categorySlug: 'employment-hr',
    name: 'Appointment Letter',
    purpose: 'Confirms appointment and essential employment terms.',
    department: 'HR',
    roleA: 'Employer',
    roleB: 'Employee',
    draftingNote: 'Include mandatory particulars required by applicable employment laws.',
    supportingDocuments: ['Offer letter', 'Job description', 'Policy handbook'],
    informationToCollect: ['Employee/employer identity', 'Appointment date, role and location', 'Probation/confirmation', 'Compensation and benefits', 'Working hours, leave and policies', 'Confidentiality/IP and conduct', 'Notice/termination', 'Acknowledgement and signatures'],
    extraSections: [APPOINTMENT_LETTER_CONDITIONAL_SECTION],
  },
  {
    slug: 'internship-agreement',
    categorySlug: 'employment-hr',
    name: 'Internship Agreement',
    purpose: 'Defines a time-bound internship and learning engagement.',
    department: 'HR',
    roleA: 'Organisation',
    roleB: 'Intern',
    draftingNote: 'The actual working relationship, not merely the label, determines legal status.',
    supportingDocuments: ['Intern identity/education details', 'Learning plan', 'Institution approval if required'],
    informationToCollect: ['Organisation and intern details', 'Learning objectives, supervisor and duration', 'Schedule and location', 'Stipend/expenses, if any', 'Confidentiality, IP and data handling', 'Safety, conduct and permitted access', 'No employment representation where legally accurate', 'Completion, early termination and certificate terms', 'Signatures'],
  },
  {
    slug: 'freelancer-independent-contractor-agreement',
    categorySlug: 'employment-hr',
    name: 'Freelancer / Independent Contractor Agreement',
    purpose: 'Engages an independent service provider.',
    department: 'HR',
    roleA: 'Client',
    roleB: 'Independent Contractor',
    draftingNote: 'Avoid misclassification; mandatory employment protections may apply depending on the real relationship.',
    supportingDocuments: ['Statement of work', 'Rate card', 'Deliverable acceptance criteria'],
    informationToCollect: ['Client and contractor details and tax identifiers where needed', 'Scope, deliverables, milestones and acceptance', 'Fees, expenses, invoice and tax treatment', 'Timeline and dependencies', 'Independent status and control', 'IP ownership/licence and portfolio rights', 'Confidentiality, data protection and security', 'Subcontracting, warranties and liability', 'Termination, handover and dispute terms'],
    extraSections: [MILESTONES_PAYMENT_SECTION],
  },
  {
    slug: 'non-solicitation-agreement',
    categorySlug: 'employment-hr',
    name: 'Non-Solicitation Agreement',
    purpose: 'Restricts specified solicitation within lawful limits.',
    department: 'Legal',
    draftingNote: 'Indian post-termination restraints can be unenforceable under section 27 of the Contract Act, subject to limited exceptions. Obtain legal review.',
    supportingDocuments: ['Employment/service agreement or transaction context'],
    informationToCollect: ['Parties and legitimate business interest', 'Protected customers/employees and defined scope', 'Restricted conduct and duration', 'Geographic/market scope if relevant', 'Exceptions and lawful disclosures', 'Remedies, governing law and signatures'],
  },
  {
    slug: 'employee-separation-agreement',
    categorySlug: 'employment-hr',
    name: 'Employee Separation Agreement',
    purpose: 'Records agreed separation and final obligations.',
    department: 'HR',
    roleA: 'Employer',
    roleB: 'Departing Employee',
    draftingNote: 'Cannot contract out of mandatory wages, gratuity, social security or other statutory entitlements.',
    supportingDocuments: ['Final settlement statement', 'Asset return checklist', 'Existing employment agreement'],
    informationToCollect: ['Employer and employee details', 'Last working day and separation reason/category', 'Salary, leave encashment, bonus and other dues', 'Return of property and access revocation', 'Confidentiality and continuing obligations', 'Release language and statutory carve-outs', 'Experience/relieving documents', 'Payment timeline and signatures'],
  },

  // 06. Finance, Lending & Investment Agreements (7)
  {
    slug: 'loan-agreement',
    categorySlug: 'finance-lending',
    name: 'Loan Agreement',
    purpose: 'Sets terms for a loan between lender and borrower.',
    department: 'Finance',
    roleA: 'Lender',
    roleB: 'Borrower',
    witnessDefault: true,
    draftingNote: 'Check lending regulation, interest rules, money-lending licences and tax implications. A template does not authorise regulated lending.',
    supportingDocuments: ['KYC and authority documents', 'Repayment schedule', 'Security documents and valuation if secured'],
    informationToCollect: ['Lender/borrower legal details and capacity', 'Principal amount, currency and disbursement date/method', 'Purpose and conditions precedent', 'Interest rate, fixed/floating basis and calculation', 'Repayment schedule and prepayment', 'Fees, taxes and permitted costs', 'Security/collateral and guarantees', 'Representations, covenants and reporting', 'Events of default, cure and acceleration', 'Enforcement, governing law and signatures'],
    extraSections: [LOAN_CONDITIONAL_SECTION],
  },
  {
    slug: 'personal-loan-agreement',
    categorySlug: 'finance-lending',
    name: 'Personal Loan Agreement',
    purpose: 'Documents a personal loan between individuals or eligible lenders.',
    department: 'Finance',
    roleA: 'Lender',
    roleB: 'Borrower',
    draftingNote: 'Use a promissory note or security document only where suitable and properly drafted.',
    supportingDocuments: ['Identity proof where appropriate', 'Bank transfer proof', 'Repayment schedule'],
    informationToCollect: ['Lender and borrower details', 'Amount and disbursement evidence', 'Interest/no-interest statement', 'Repayment dates and method', 'Late payment/default and grace period', 'Prepayment and receipts', 'Any security/guarantor', 'Dispute resolution and signatures'],
    extraSections: [LOAN_CONDITIONAL_SECTION],
  },
  {
    slug: 'business-loan-agreement',
    categorySlug: 'finance-lending',
    name: 'Business Loan Agreement',
    purpose: 'Documents financing for a business.',
    department: 'Finance',
    roleA: 'Lender',
    roleB: 'Borrower Entity',
    witnessDefault: true,
    draftingNote: 'Check Companies Act charge filings, RBI-regulated lender requirements and applicable security laws.',
    supportingDocuments: ['Board resolution', 'Financial statements', 'Security and charge documents', 'KYC and corporate records'],
    informationToCollect: ['Borrower entity, directors/authorised signatories and lender', 'Facility amount, purpose and drawdown', 'Interest, fees, repayment and prepayment', 'Conditions precedent and utilisation', 'Security, guarantees and ranking', 'Financial covenants and reporting', 'Representations and undertakings', 'Default, acceleration and enforcement', 'Regulatory, tax and dispute clauses'],
    extraSections: [LOAN_CONDITIONAL_SECTION],
  },
  {
    slug: 'investment-agreement',
    categorySlug: 'finance-lending',
    name: 'Investment Agreement',
    purpose: 'Records an investment into a company or venture.',
    department: 'Finance',
    roleA: 'Issuer / Investee Company',
    roleB: 'Investor',
    draftingNote: 'Equity issuance and foreign investment must comply with company, securities, FEMA and tax rules as applicable.',
    supportingDocuments: ['Cap table', 'Due diligence disclosures', 'Corporate approvals', 'Valuation and subscription documents'],
    informationToCollect: ['Issuer/investee and investor details', 'Investment amount, instrument and valuation', 'Share/equity or other rights issued', 'Conditions precedent and closing mechanics', 'Representations, warranties and disclosures', 'Governance, information and reserved rights', 'Use of proceeds and milestones', 'Transfer, exit and anti-dilution terms', 'Default, indemnity and dispute resolution'],
    extraSections: [MILESTONES_PAYMENT_SECTION],
  },
  {
    slug: 'promissory-note',
    categorySlug: 'finance-lending',
    name: 'Promissory Note',
    purpose: 'A written unconditional promise to pay a specified sum, where legally valid.',
    department: 'Finance',
    roleA: 'Maker (Promisor)',
    roleB: 'Payee',
    eSignEligibility: 'excluded_by_it_act',
    draftingNote: 'Negotiable Instruments Act and applicable stamp requirements may apply. First Schedule to IT Act, 2000 excludes negotiable instruments (other than cheques) from electronic signature — verify physical execution.',
    supportingDocuments: ['Underlying transaction records'],
    informationToCollect: ['Maker and payee details', 'Exact amount and currency', 'Unconditional promise to pay', 'Payable on demand or specified date', 'Interest terms if any', 'Place/mode of payment', 'Date and maker signature'],
  },
  {
    slug: 'guarantee-agreement',
    categorySlug: 'finance-lending',
    name: 'Guarantee Agreement',
    purpose: "Creates a guarantee for a debtor's obligation.",
    department: 'Finance',
    roleA: 'Creditor',
    roleB: 'Surety / Guarantor',
    draftingNote: 'Distinguish a guarantee from an indemnity and specify the exact liability assumed.',
    supportingDocuments: ['Underlying contract', 'Authority and identity documents'],
    informationToCollect: ['Creditor, principal debtor and surety details', 'Underlying obligation', 'Scope, cap and duration', 'Demand process and notice', 'Continuing guarantee or specific transaction', 'Variation, discharge and release', 'Indemnity and enforcement', 'Signatures'],
  },
  {
    slug: 'debt-settlement-agreement',
    categorySlug: 'finance-lending',
    name: 'Debt Settlement Agreement',
    purpose: 'Settles an outstanding debt for agreed terms.',
    department: 'Finance',
    roleA: 'Creditor',
    roleB: 'Debtor',
    draftingNote: 'Make clear whether release occurs on signing or only after cleared funds.',
    supportingDocuments: ['Original debt documents', 'Statement of account', 'Settlement approval'],
    informationToCollect: ['Creditor/debtor details and original debt reference', 'Verified outstanding balance', 'Settlement amount and payment dates', 'Discount/waiver and conditions', 'Effect of timely payment on balance', 'Default consequences and revival terms', 'Credit reporting implications where relevant', 'Release and signatures'],
  },

  // 07. Property, Construction & Real Estate Agreements (6)
  {
    slug: 'agreement-to-sell-property',
    categorySlug: 'property-real-estate',
    name: 'Agreement to Sell Property',
    purpose: 'Records terms for a proposed sale of immovable property.',
    department: 'Legal',
    roleA: 'Seller',
    roleB: 'Buyer',
    eSignEligibility: 'excluded_by_it_act',
    witnessDefault: true,
    draftingNote: 'An agreement to sell is not itself a conveyance of title. Note IT Act, 2000 First Schedule exclusions for contracts for sale/conveyance of immovable property; verify physical execution, stamp duty and registration.',
    supportingDocuments: ['Title deeds and chain of title', 'Encumbrance certificate', 'Tax/khata records', 'Approved plan and occupancy/completion certificate as applicable'],
    informationToCollect: ['Seller/buyer details and authority', 'Complete property schedule, survey/khata/municipal identifiers', 'Title history and encumbrance disclosures', 'Sale consideration, advance and payment milestones', 'Conditions precedent and due diligence', 'Possession date and vacant possession', 'Approvals, taxes, utilities and outgoings', 'Default, refund, specific performance and termination', 'Execution, stamp duty and registration plan'],
    extraSections: [PROPERTY_CONVEYANCE_SECTION],
  },
  {
    slug: 'sale-deed',
    categorySlug: 'property-real-estate',
    name: 'Sale Deed',
    purpose: 'Conveys ownership of immovable property upon valid execution and registration.',
    department: 'Legal',
    roleA: 'Transferor / Vendor',
    roleB: 'Transferee / Vendee',
    eSignEligibility: 'excluded_by_it_act',
    witnessDefault: true,
    draftingNote: 'Must be drafted and registered in accordance with applicable law and local Sub-Registrar requirements. Excluded from IT Act e-signature under First Schedule. Professional conveyancing review is essential.',
    supportingDocuments: ['Title chain', 'Encumbrance certificate', 'Tax/khata and approvals', 'Identity and PAN documents as required'],
    informationToCollect: ['Transferor/transferee identities and capacity', 'Detailed property schedule and boundaries', 'Title and source of ownership', 'Consideration and receipt details', 'Possession and rights transferred', 'Encumbrances, easements and disclosures', 'Indemnity and covenants for title', 'Stamp duty, registration and execution details'],
    extraSections: [PROPERTY_CONVEYANCE_SECTION],
  },
  {
    slug: 'gift-deed-immovable-property',
    categorySlug: 'property-real-estate',
    name: 'Gift Deed (Immovable Property)',
    purpose: 'Transfers immovable property without consideration as a gift.',
    department: 'Legal',
    roleA: 'Donor',
    roleB: 'Donee',
    eSignEligibility: 'excluded_by_it_act',
    witnessDefault: true,
    draftingNote: 'Immovable property gifts generally require a registered instrument, attestation by two witnesses, and applicable stamp duty; excluded from IT Act e-signature.',
    supportingDocuments: ['Title deeds', 'Encumbrance and property records', 'Identity documents'],
    informationToCollect: ['Donor and donee identities and capacity', 'Detailed property schedule', "Donor's title and authority", 'Voluntary gift without consideration', "Donee acceptance during donor's lifetime", 'Possession/rights and conditions', 'Witnesses, stamp duty and registration'],
    extraSections: [PROPERTY_CONVEYANCE_SECTION],
  },
  {
    slug: 'construction-agreement',
    categorySlug: 'property-real-estate',
    name: 'Construction Agreement',
    purpose: 'Sets terms for construction works.',
    department: 'Operations',
    roleA: 'Owner',
    roleB: 'Contractor',
    draftingNote: 'Check building permissions, local development rules, labour, safety and RERA implications where relevant.',
    supportingDocuments: ['Approved plans and permits', 'BOQ and drawings', 'Contractor licences/insurance', 'Site handover record'],
    informationToCollect: ['Owner and contractor details', 'Site description and lawful authority', 'Drawings, specifications and bill of quantities', 'Contract price, taxes and payment milestones', 'Start/completion dates and extensions', 'Materials, quality, testing and supervision', 'Safety, labour and statutory compliance', 'Variations, delay damages and defects liability', 'Insurance, indemnity and termination', 'Handover, certificates and dispute resolution'],
    extraSections: [MILESTONES_PAYMENT_SECTION],
  },
  {
    slug: 'interior-design-renovation-agreement',
    categorySlug: 'property-real-estate',
    name: 'Interior Design / Renovation Agreement',
    purpose: 'Engages a designer or contractor for interior works.',
    department: 'Operations',
    roleA: 'Client',
    roleB: 'Designer / Contractor',
    draftingNote: 'Attach approved drawings and signed variation orders to reduce disputes.',
    supportingDocuments: ['Drawings and specifications', 'BOQ/quotation', 'Material schedule', 'Site condition photos'],
    informationToCollect: ['Client and service provider details', 'Site, scope and design deliverables', 'Materials, brands, finishes and samples', 'Budget, taxes and payment milestones', 'Procurement and ownership of materials', 'Timeline, site access and working hours', 'Change orders and cost variation', 'Defects, warranty and snag list', 'Safety, damage, termination and handover'],
    extraSections: [MILESTONES_PAYMENT_SECTION],
  },
  {
    slug: 'property-management-agreement',
    categorySlug: 'property-real-estate',
    name: 'Property Management Agreement',
    purpose: 'Appoints a manager to operate or maintain property.',
    department: 'Operations',
    roleA: 'Property Owner',
    roleB: 'Property Manager',
    draftingNote: 'Set strict limits on authority to sign leases, spend money or initiate proceedings.',
    supportingDocuments: ['Ownership/authority proof', 'Property inventory', 'Service standards and fee schedule'],
    informationToCollect: ['Owner and manager details', 'Property description', 'Authority and limits of manager', 'Services, tenant sourcing and rent collection', 'Fees, expenses and accounting', 'Maintenance approval thresholds', 'Deposits, records and reporting', 'Compliance, insurance and confidentiality', 'Term, termination and handover'],
  },

  // 08. Technology, Software, Data & IP Agreements (6)
  {
    slug: 'software-development-agreement',
    categorySlug: 'technology-ip',
    name: 'Software Development Agreement',
    purpose: 'Commissions custom software development.',
    department: 'Operations',
    roleA: 'Client',
    roleB: 'Developer / Vendor',
    draftingNote: 'Define ownership of pre-existing tools, custom code, datasets and reusable components separately.',
    supportingDocuments: ['Statement of work', 'Technical specification', 'Acceptance test plan', 'Third-party dependency list'],
    informationToCollect: ['Client/developer legal details', 'Functional scope, specifications and exclusions', 'Milestones, delivery and acceptance tests', 'Fees, taxes and change requests', 'Source code, IP ownership and licences', 'Open-source and third-party components', 'Security, privacy and data handling', 'Warranties, maintenance and support', 'Delay, termination, transition and liability', 'Dispute and signatures'],
    extraSections: [MILESTONES_PAYMENT_SECTION],
  },
  {
    slug: 'saas-subscription-agreement',
    categorySlug: 'technology-ip',
    name: 'SaaS Subscription Agreement',
    purpose: 'Sets terms for access to hosted software.',
    department: 'Sales',
    roleA: 'SaaS Provider',
    roleB: 'Customer',
    draftingNote: 'Ensure consumer, privacy, tax and data protection obligations are accurately addressed.',
    supportingDocuments: ['Order form', 'DPA', 'SLA', 'Security documentation'],
    informationToCollect: ['Provider/customer details', 'Service description, subscription term and users', 'Plans, fees, taxes, renewal and payment', 'Permitted use and account security', 'Availability/support and SLA reference', 'Customer data, processing and export', 'Privacy, security and subprocessors', 'IP, restrictions and feedback', 'Suspension, termination and data deletion', 'Liability, indemnity and dispute terms'],
    extraSections: [SAAS_CONDITIONAL_SECTION],
  },
  {
    slug: 'software-licence-agreement',
    categorySlug: 'technology-ip',
    name: 'Software Licence Agreement',
    purpose: 'Grants defined rights to use software.',
    department: 'Sales',
    roleA: 'Licensor',
    roleB: 'Licensee',
    draftingNote: 'Distinguish perpetual, subscription, concurrent, named-user and enterprise licensing.',
    supportingDocuments: ['Product schedule', 'End-user terms', 'Open-source notices'],
    informationToCollect: ['Licensor/licensee details', 'Software/product and version', 'Licence type, scope, users, devices and territory', 'Term, fees and permitted deployment', 'Restrictions, copying and reverse engineering', 'Updates, support and maintenance', 'IP ownership and third-party notices', 'Audit, breach, termination and deletion', 'Warranty/liability and governing law'],
  },
  {
    slug: 'data-processing-agreement-dpa',
    categorySlug: 'technology-ip',
    name: 'Data Processing Agreement (DPA)',
    purpose: 'Allocates privacy and data-processing obligations.',
    department: 'Legal',
    roleA: 'Data Fiduciary / Controller',
    roleB: 'Data Processor',
    draftingNote: 'Map obligations to the laws actually applicable, including the DPDP Act, 2023 and rules/commencement status at the relevant time.',
    supportingDocuments: ['Data inventory', 'Security measures schedule', 'Subprocessor list', 'Incident process'],
    informationToCollect: ['Controller/processor roles and parties', 'Processing subject matter, duration and purpose', 'Data categories and data subject groups', 'Documented instructions and confidentiality', 'Security controls and incident notification', 'Subprocessor approval and flow-down', 'Assistance with rights requests and impact assessments', 'Cross-border transfers and retention/deletion', 'Audit, liability and termination'],
    extraSections: [DPA_CONDITIONAL_SECTION],
  },
  {
    slug: 'api-licence-access-agreement',
    categorySlug: 'technology-ip',
    name: 'API Licence / Access Agreement',
    purpose: 'Controls access to and use of an API.',
    department: 'Operations',
    roleA: 'API Provider',
    roleB: 'Developer / Licensee',
    draftingNote: 'Do not expose secrets in the agreement or store API keys in generated PDFs.',
    supportingDocuments: ['API documentation', 'Security standards', 'Pricing schedule'],
    informationToCollect: ['Provider and developer details', 'API endpoints, version and documentation', 'Keys, authentication and usage limits', 'Permitted purpose and prohibited use', 'Rate limits, uptime and change/deprecation policy', 'Fees, billing and overage', 'Data use, retention and security', 'IP, attribution and branding', 'Suspension, termination and dispute terms'],
  },
  {
    slug: 'technology-support-maintenance-agreement',
    categorySlug: 'technology-ip',
    name: 'Technology Support & Maintenance Agreement',
    purpose: 'Defines technical support and maintenance services.',
    department: 'Operations',
    roleA: 'Customer',
    roleB: 'Support Provider',
    draftingNote: 'Define customer backup and access responsibilities explicitly.',
    supportingDocuments: ['Asset/system inventory', 'SLA', 'Support matrix'],
    informationToCollect: ['Customer/provider and covered systems', 'Support scope and exclusions', 'Hours, severity levels and response targets', 'Patch, update and backup responsibilities', 'Remote access and security requirements', 'Fees and additional work rates', 'Incident escalation and reporting', 'Renewal, termination and transition'],
  },

  // 09. Sales, Marketing, Media & Commercial Growth (6)
  {
    slug: 'sales-agreement',
    categorySlug: 'sales-marketing',
    name: 'Sales Agreement',
    purpose: 'Records sale of goods or services.',
    department: 'Sales',
    roleA: 'Seller',
    roleB: 'Buyer',
    draftingNote: 'For goods, align with Sale of Goods Act and consumer/product laws as applicable.',
    supportingDocuments: ['Quotation/order form', 'Specifications', 'Delivery schedule'],
    informationToCollect: ['Seller/buyer details', 'Goods/services description, quantity and specifications', 'Price, taxes, payment and credit terms', 'Delivery, risk and title transfer', 'Inspection and acceptance', 'Warranties, returns and remedies', 'Liability, force majeure and termination', 'Dispute terms and signatures'],
    extraSections: [MILESTONES_PAYMENT_SECTION],
  },
  {
    slug: 'purchase-agreement',
    categorySlug: 'sales-marketing',
    name: 'Purchase Agreement',
    purpose: "Documents a buyer's purchase commitment.",
    department: 'Operations',
    roleA: 'Buyer',
    roleB: 'Seller',
    draftingNote: "If used as a purchase order, state acceptance mechanics and precedence with supplier terms.",
    supportingDocuments: ['Purchase order', 'Technical specifications', 'Vendor quotation'],
    informationToCollect: ['Buyer/seller details', 'Purchase items, quantity and specifications', 'Price, taxes, discounts and payment', 'Delivery place/date and packaging', 'Inspection, rejection and replacements', 'Warranty and liability', 'Cancellation and dispute terms'],
  },
  {
    slug: 'digital-marketing-services-agreement',
    categorySlug: 'sales-marketing',
    name: 'Digital Marketing Services Agreement',
    purpose: 'Engages an agency for defined marketing services.',
    department: 'Sales',
    roleA: 'Client',
    roleB: 'Marketing Agency',
    draftingNote: 'Clearly distinguish agency fees from platform spend. Avoid guaranteed results or misleading performance claims.',
    supportingDocuments: ['Campaign brief', 'Media plan and budget', 'Brand assets', 'Access/authorisation schedule'],
    informationToCollect: ['Client/agency details', 'Channels and scope: SEO, social, ads, content, email etc.', 'Deliverables, calendar and approval process', 'Ad spend vs agency fee and who pays platforms', 'Access, account ownership and permissions', 'Performance metrics and no-guarantee statement', 'Creative/IP ownership and licences', 'Data, pixels, leads and privacy responsibilities', 'Reporting, term, termination and handover'],
  },
  {
    slug: 'influencer-creator-agreement',
    categorySlug: 'sales-marketing',
    name: 'Influencer / Creator Agreement',
    purpose: 'Engages a creator to produce promotional content.',
    department: 'Sales',
    roleA: 'Brand / Agency',
    roleB: 'Creator / Influencer',
    draftingNote: 'Include applicable advertising disclosure requirements and platform policies.',
    supportingDocuments: ['Campaign brief', 'Content schedule', 'Usage rights schedule'],
    informationToCollect: ['Brand/agency and creator identities', 'Deliverables, platforms, format and posting dates', 'Fees, expenses and payment conditions', 'Usage rights, term, territory and paid amplification', 'Disclosure of material connection/advertising', 'Approval, revisions and takedown', 'Exclusivity and category restrictions', 'Metrics, authenticity and compliance', 'Cancellation, indemnity and signatures'],
  },
  {
    slug: 'affiliate-referral-agreement',
    categorySlug: 'sales-marketing',
    name: 'Affiliate / Referral Agreement',
    purpose: 'Pays commission for qualified referrals or sales.',
    department: 'Sales',
    roleA: 'Company',
    roleB: 'Affiliate / Referrer',
    draftingNote: 'Define attribution disputes and prevent misleading claims or spam.',
    supportingDocuments: ['Commission schedule', 'Tracking rules', 'Brand guidelines'],
    informationToCollect: ['Company and affiliate details', 'Referral method and tracking attribution', 'Qualified lead/sale definition', 'Commission rate, attribution window and payout', 'Returns, fraud, chargebacks and clawbacks', 'Brand use and advertising restrictions', 'Privacy/consent and prohibited traffic', 'Term, termination and outstanding commission'],
  },
  {
    slug: 'commission-agreement',
    categorySlug: 'sales-marketing',
    name: 'Commission Agreement',
    purpose: 'Defines commission-based compensation.',
    department: 'Sales',
    roleA: 'Principal',
    roleB: 'Agent / Referrer',
    draftingNote: 'State whether the agent can bind the principal or merely introduce customers.',
    supportingDocuments: ['Rate schedule', 'Sales process and attribution policy'],
    informationToCollect: ['Principal and agent/referrer details', 'Products/services and territory', 'Commission trigger and rate', 'Calculation base: gross/net, taxes, refunds', 'Payment schedule and reporting', 'Expenses, exclusivity and authority limits', 'Clawback, termination and post-termination pipeline', 'Signatures'],
  },

  // 10. Education, Training & Professional Services (3)
  {
    slug: 'student-enrolment-agreement',
    categorySlug: 'education-training',
    name: 'Student Enrolment Agreement',
    purpose: 'Sets terms for admission to a course or programme.',
    department: 'Operations',
    roleA: 'Institution',
    roleB: 'Student / Guardian',
    draftingNote: 'Consumer protection and education-sector rules may apply; do not promise unapproved qualifications.',
    supportingDocuments: ['Admission form', 'Fee schedule', 'Course rules'],
    informationToCollect: ['Institution/student and guardian details where appropriate', 'Course, duration, delivery mode and eligibility', 'Fees, taxes, instalments and refund policy', 'Attendance, assessment and certification', 'Code of conduct and disciplinary process', 'Learning materials, IP and recording consent', 'Data/privacy and communication', 'Withdrawal, suspension and grievance process'],
  },
  {
    slug: 'training-services-agreement',
    categorySlug: 'education-training',
    name: 'Training Services Agreement',
    purpose: 'Engages a trainer or institution to deliver training.',
    department: 'HR',
    roleA: 'Client',
    roleB: 'Trainer / Institution',
    draftingNote: 'Specify whether certificates are attendance certificates or accredited qualifications.',
    supportingDocuments: ['Course outline', 'Trainer profile', 'Training calendar'],
    informationToCollect: ['Client/provider details', 'Subject, learning outcomes and audience', 'Dates, hours, mode and venue', 'Trainer qualifications and substitution', 'Fees, expenses and cancellation', 'Materials, recording and IP rights', 'Attendance, evaluation and certificates', 'Confidentiality, safety and termination'],
  },
  {
    slug: 'coaching-agreement',
    categorySlug: 'education-training',
    name: 'Coaching Agreement',
    purpose: 'Defines a coaching or mentoring engagement.',
    department: 'Operations',
    roleA: 'Coach / Mentor',
    roleB: 'Client',
    draftingNote: 'Clarify professional boundaries and avoid representing coaching as regulated clinical care.',
    supportingDocuments: ['Programme outline', 'Code of conduct'],
    informationToCollect: ['Coach/client details', 'Coaching purpose and scope', 'Session count, duration, mode and rescheduling', 'Fees, payment and cancellation policy', 'Confidentiality and records', 'Client responsibilities and boundaries', 'No guarantee of outcomes', 'Termination and dispute process'],
  },

  // 11. Logistics, Transport, Manufacturing & Supply Chain (4)
  {
    slug: 'transportation-agreement',
    categorySlug: 'logistics-supply-chain',
    name: 'Transportation Agreement',
    purpose: 'Engages a carrier to transport goods or people, as applicable.',
    department: 'Operations',
    roleA: 'Customer',
    roleB: 'Carrier',
    draftingNote: 'Different rules apply to passenger transport, goods carriage and multimodal transport.',
    supportingDocuments: ['Vehicle/permit/insurance records', 'Consignment note', 'Cargo manifest'],
    informationToCollect: ['Customer/carrier details and licences', 'Cargo/passenger scope and route', 'Pickup/delivery locations and schedule', 'Rates, fuel surcharge, tolls and taxes', 'Loading, unloading and packaging responsibilities', 'Insurance, declared value and liability limits', 'Tracking, proof of delivery and claims', 'Delays, loss, damage and force majeure', 'Compliance, termination and dispute terms'],
  },
  {
    slug: 'fleet-management-agreement',
    categorySlug: 'logistics-supply-chain',
    name: 'Fleet Management Agreement',
    purpose: 'Defines management of vehicles and fleet operations.',
    department: 'Operations',
    roleA: 'Fleet Owner',
    roleB: 'Fleet Operator',
    draftingNote: 'Clarify responsibility for driver employment, statutory compliance and accident claims.',
    supportingDocuments: ['Vehicle register', 'Maintenance schedule', 'Insurance and permit records'],
    informationToCollect: ['Fleet owner/operator details', 'Vehicle list and authorised usage', 'Driver, maintenance and safety responsibilities', 'Fuel, repairs, tyres and operating costs', 'GPS/telematics and data use', 'Insurance, permits, tax and compliance', 'Performance reporting and service levels', 'Accident, downtime and replacement process', 'Term, termination and handover'],
  },
  {
    slug: 'manufacturing-agreement',
    categorySlug: 'logistics-supply-chain',
    name: 'Manufacturing Agreement',
    purpose: 'Sets terms for manufacturing products to specification.',
    department: 'Operations',
    roleA: 'Brand Owner / Buyer',
    roleB: 'Manufacturer',
    draftingNote: 'Allocate product compliance and recall obligations clearly.',
    supportingDocuments: ['Specifications', 'Quality plan', 'Approved samples', 'Regulatory certifications'],
    informationToCollect: ['Brand owner/buyer and manufacturer details', 'Product specifications, drawings and bill of materials', 'Forecasts, minimum order and capacity', 'Price, tooling and payment', 'Quality testing, inspection and acceptance', 'Raw material sourcing and traceability', 'IP, tooling ownership and confidentiality', 'Compliance, recall and product liability', 'Delivery, delay, termination and dispute terms'],
    extraSections: [MILESTONES_PAYMENT_SECTION],
  },
  {
    slug: 'warehousing-agreement',
    categorySlug: 'logistics-supply-chain',
    name: 'Warehousing Agreement',
    purpose: 'Covers storage and handling of goods.',
    department: 'Operations',
    roleA: 'Warehouse Operator',
    roleB: 'Customer',
    draftingNote: 'Identify hazardous, perishable or regulated goods and any special licence requirements.',
    supportingDocuments: ['Goods inventory', 'Warehouse layout', 'Insurance details', 'Handling SOP'],
    informationToCollect: ['Warehouse operator/customer details', 'Facility and permitted goods', 'Storage charges, handling and access fees', 'Inventory records and stock reconciliation', 'Security, temperature and handling standards', 'Insurance and loss/damage liability', 'Inspection, audit and release process', 'Term, termination and stock removal'],
  },

  // 12. Healthcare, Hospitality, Retail & Other Industries (5)
  {
    slug: 'healthcare-services-agreement',
    categorySlug: 'healthcare-hospitality-retail',
    name: 'Healthcare Services Agreement',
    purpose: "Defines a healthcare provider's services and administrative terms.",
    department: 'Operations',
    roleA: 'Healthcare Provider',
    roleB: 'Patient / Organisation',
    draftingNote: 'A commercial agreement does not replace informed clinical consent, professional standards or healthcare regulations.',
    supportingDocuments: ['Service schedule', 'Privacy notice', 'Consent forms'],
    informationToCollect: ['Provider and patient/organisation details', 'Service scope and provider credentials', 'Fees, billing and payment', 'Consent and clinical documentation process', 'Privacy, records and access', 'Emergency and referral procedures', 'Complaints, liability and termination'],
  },
  {
    slug: 'patient-consent-form',
    categorySlug: 'healthcare-hospitality-retail',
    name: 'Patient Consent Form',
    purpose: 'Records consent to a specified procedure or service.',
    department: 'Operations',
    roleA: 'Patient / Representative',
    roleB: 'Treating Clinician / Facility',
    draftingNote: 'Consent must be informed, voluntary and specific. A generic blanket waiver is not an adequate substitute.',
    supportingDocuments: ['Relevant clinical information and patient information sheet'],
    informationToCollect: ['Patient identity and authorised representative if applicable', 'Procedure/service and treating professional', 'Purpose, material risks, benefits and alternatives', 'Opportunity for questions and voluntary decision', 'Specific permissions and limitations', 'Date/time, patient/representative and clinician signatures'],
  },
  {
    slug: 'hotel-accommodation-services-agreement',
    categorySlug: 'healthcare-hospitality-retail',
    name: 'Hotel / Accommodation Services Agreement',
    purpose: 'Defines accommodation services for an individual or group booking.',
    department: 'Operations',
    roleA: 'Hotel / Property Operator',
    roleB: 'Guest / Corporate Booker',
    draftingNote: 'Check local lodging, tax, safety and guest-record requirements.',
    supportingDocuments: ['Booking schedule', 'Guest list', 'Corporate rate schedule'],
    informationToCollect: ['Hotel/guest or corporate booker details', 'Property, room types, occupancy and dates', 'Rates, taxes, deposits and payment', 'Cancellation, no-show and modification', 'Included services and additional charges', 'Guest rules, safety and liability', 'Data handling and complaint process'],
  },
  {
    slug: 'event-management-agreement',
    categorySlug: 'healthcare-hospitality-retail',
    name: 'Event Management Agreement',
    purpose: 'Engages an organiser to plan and deliver an event.',
    department: 'Operations',
    roleA: 'Client',
    roleB: 'Event Organiser',
    draftingNote: 'Allocate responsibility for permits, public safety and third-party vendors.',
    supportingDocuments: ['Event brief', 'Budget', 'Run sheet', 'Venue/vendor contracts'],
    informationToCollect: ['Client/organiser details', 'Event date, venue, audience and scope', 'Deliverables, suppliers and staffing', 'Budget, fees, deposit and change orders', 'Permits, safety, insurance and crowd management', 'Cancellation, postponement and force majeure', 'Photography/recording and IP permissions', 'Vendor liability, handover and settlement'],
    extraSections: [MILESTONES_PAYMENT_SECTION],
  },
  {
    slug: 'retail-vendor-agreement',
    categorySlug: 'healthcare-hospitality-retail',
    name: 'Retail Vendor Agreement',
    purpose: 'Sets terms for a vendor selling through a retailer or marketplace.',
    department: 'Sales',
    roleA: 'Retailer / Marketplace',
    roleB: 'Vendor',
    draftingNote: 'Consumer protection, e-commerce and product-specific rules may apply.',
    supportingDocuments: ['Product catalogue', 'Price list', 'Compliance certificates'],
    informationToCollect: ['Retailer/vendor details', 'Products, listing and territory/channel', 'Wholesale price, commission and settlement', 'Inventory, fulfilment and returns', 'Product compliance, warranties and recalls', 'Brand/IP and marketing permissions', 'Customer data and confidentiality', 'Termination and unsold stock treatment'],
  },

  // 13. Legal Declarations, Undertakings & Supporting Documents (7)
  {
    slug: 'affidavit',
    categorySlug: 'legal-declarations',
    name: 'Affidavit',
    purpose: 'A sworn or affirmed statement of facts for a specified legal purpose.',
    department: 'Legal',
    roleA: 'Deponent',
    roleB: 'Recipient Authority / Counterparty',
    eSignEligibility: 'conditional_review',
    draftingNote: 'An affidavit is not merely a signed declaration; prescribed oath/attestation before an authorised officer and format may apply.',
    supportingDocuments: ['Supporting records/exhibits', 'Identity proof as required'],
    informationToCollect: ['Deponent identity and address', 'Numbered factual statements based on personal knowledge/information', 'Source of information where not personal knowledge', 'Purpose and authority requiring affidavit', 'Verification clause', 'Date, place and signature', 'Oath/affirmation before authorised officer'],
  },
  {
    slug: 'undertaking',
    categorySlug: 'legal-declarations',
    name: 'Undertaking',
    purpose: 'A formal promise to do or refrain from doing something.',
    department: 'Legal',
    roleA: 'Promisor / Undertaking Party',
    roleB: 'Recipient / Authority',
    draftingNote: 'Make the undertaking precise and consistent with law and any court/authority directions.',
    supportingDocuments: ['Underlying application/order/contract'],
    informationToCollect: ['Person/entity giving undertaking', 'Recipient/authority', 'Specific action or restraint promised', 'Deadline, duration and conditions', 'Consequences of non-compliance', 'Authority and capacity', 'Date, place and signature'],
  },
  {
    slug: 'consent-form',
    categorySlug: 'legal-declarations',
    name: 'Consent Form',
    purpose: 'Records permission for a clearly described activity.',
    department: 'Legal',
    roleA: 'Consenting Person',
    roleB: 'Organisation / Recipient',
    draftingNote: 'Consent should be specific, informed and freely given; separate unrelated permissions.',
    supportingDocuments: ['Information sheet or privacy notice'],
    informationToCollect: ['Person giving consent and capacity', 'Activity, purpose and scope', 'Information about material consequences', 'Voluntary nature and withdrawal process', 'Data/recording/photo permissions if relevant', 'Date, place and signature'],
  },
  {
    slug: 'authorisation-letter',
    categorySlug: 'legal-declarations',
    name: 'Authorisation Letter',
    purpose: "Authorises a person to perform defined acts on another's behalf.",
    department: 'Legal',
    roleA: 'Authorising Person / Entity',
    roleB: 'Authorised Representative',
    draftingNote: 'An authorisation letter is not a substitute for a power of attorney where formal authority is required.',
    supportingDocuments: ['Identity proof', 'Entity board resolution/POA where needed'],
    informationToCollect: ['Authorising person/entity and authorised representative', 'Specific acts and limits of authority', 'Validity period and revocation', 'Documents or assets covered', 'Identity details and signatures', 'Witness/attestation if required'],
  },
  {
    slug: 'board-resolution',
    categorySlug: 'legal-declarations',
    name: 'Board Resolution',
    purpose: "Records a company board's decision.",
    department: 'Legal',
    roleA: 'Company / Chairperson',
    roleB: 'Company Secretary / Authorised Signatory',
    draftingNote: 'Follow Companies Act, rules and secretarial standards; some matters require shareholder approval or filings.',
    supportingDocuments: ['Agenda and explanatory notes', 'Meeting minutes', 'Articles and statutory references'],
    informationToCollect: ['Company name and CIN', 'Board meeting date, time and place or valid circular process', 'Directors present and quorum', 'Exact resolution text and authority granted', 'Relevant disclosures/abstentions', 'Chairperson/company secretary certification and signatures'],
  },
  {
    slug: 'power-of-attorney',
    categorySlug: 'legal-declarations',
    name: 'Power of Attorney',
    purpose: 'Authorises an agent to act on behalf of a principal.',
    department: 'Legal',
    roleA: 'Principal / Donor',
    roleB: 'Attorney / Agent',
    eSignEligibility: 'excluded_by_it_act',
    witnessDefault: true,
    draftingNote: 'Powers of Attorney are excluded from IT Act, 2000 electronic signatures under the First Schedule. Formalities (witnesses, notarisation, registration, stamp duty) vary by purpose and state.',
    supportingDocuments: ['Identity and authority documents', 'Property title documents if relevant'],
    informationToCollect: ['Principal and agent identity/capacity', 'Specific or general powers granted', 'Property/transaction details where relevant', 'Commencement, duration and revocation', 'Restrictions and reporting', 'Execution, witnesses, notarisation/registration/stamp formalities'],
  },
  {
    slug: 'declaration',
    categorySlug: 'legal-declarations',
    name: 'Declaration',
    purpose: 'States facts or status for a defined administrative/legal purpose.',
    department: 'Legal',
    roleA: 'Declarant',
    roleB: 'Recipient Authority',
    draftingNote: 'Do not label a declaration an affidavit unless oath/affirmation formalities are completed.',
    supportingDocuments: ['Supporting records as relevant'],
    informationToCollect: ['Declarant identity and capacity', 'Specific statements of fact', 'Purpose and recipient', 'Basis of knowledge and supporting references', 'Truthfulness statement', 'Date, place and signature'],
  },

  // 14. Commercial Orders, Procurement & Billing Documents (3 from Handbook pp.39-40)
  {
    slug: 'work-order',
    categorySlug: 'commercial-orders-billing',
    name: 'Work Order',
    purpose: 'Authorises specified work under agreed commercial terms.',
    department: 'Operations',
    roleA: 'Issuer / Client',
    roleB: 'Contractor',
    draftingNote: 'Link it to the governing MSA or service contract and define precedence.',
    supportingDocuments: ['Quotation', 'Scope/specification', 'Drawings and safety plan'],
    informationToCollect: ['Issuer and contractor details', 'Work description, location and scope', 'Price/BOQ, taxes and payment milestones', 'Schedule and completion date', 'Quality, safety and acceptance criteria', 'Change control and variation rates', 'Warranty/defects and delay terms', 'Authorised signatures'],
    extraSections: [MILESTONES_PAYMENT_SECTION],
  },
  {
    slug: 'purchase-order',
    categorySlug: 'commercial-orders-billing',
    name: 'Purchase Order',
    purpose: 'Authorises purchase of specified goods/services.',
    department: 'Operations',
    roleA: 'Buyer',
    roleB: 'Supplier',
    draftingNote: "Prevent conflicting supplier terms from silently overriding the buyer's conditions.",
    supportingDocuments: ['Approved quotation', 'Vendor master data'],
    informationToCollect: ['Buyer/supplier details', 'PO number/date', 'Items, quantities, unit prices and taxes', 'Delivery address/date and shipping terms', 'Payment terms', 'Inspection and acceptance', 'Terms incorporated by reference', 'Authorised approval'],
    extraSections: [MILESTONES_PAYMENT_SECTION],
  },
  {
    slug: 'invoice-payment-request',
    categorySlug: 'commercial-orders-billing',
    name: 'Invoice / Payment Request',
    purpose: 'Requests payment for supplied goods or services.',
    department: 'Finance',
    roleA: 'Supplier',
    roleB: 'Customer',
    draftingNote: 'An invoice is generally a commercial/tax document, not an agreement or proof by itself that all contract terms were accepted.',
    supportingDocuments: ['PO/service acceptance/delivery proof'],
    informationToCollect: ['Supplier and customer legal details', 'Invoice number/date', 'Description, quantity, unit price and taxable value', 'Applicable tax rates and amounts', 'Total payable and currency', 'Due date and payment instructions', 'Relevant PO/contract reference'],
  },

  // 15. Insurance, Banking & Regulated Sector Documents (3 from Handbook pp.42-43)
  {
    slug: 'insurance-settlement-release-agreement',
    categorySlug: 'insurance-regulated',
    name: 'Insurance Settlement & Release Agreement',
    purpose: 'Records an agreed insurance or claim settlement and release of specified claims.',
    department: 'Finance',
    roleA: 'Insurer / Paying Party',
    roleB: 'Claimant / Insured',
    eSignEligibility: 'conditional_review',
    draftingNote: 'Obtain specialist insurance/regulatory review; do not waive statutory policyholder rights or third-party claims inadvertently.',
    supportingDocuments: ['Policy schedule', 'Claim assessment/surveyor report', 'KYC & bank discharge voucher'],
    informationToCollect: ['Insurer and insured/claimant details', 'Policy number, claim number and loss event details', 'Assessed settlement amount and payment timeline', 'Scope of claim release and exclusions', 'Subrogation and salvage rights', 'Tax, confidentiality and dispute resolution'],
  },
  {
    slug: 'escrow-custody-agreement',
    categorySlug: 'insurance-regulated',
    name: 'Escrow & Custody Agreement',
    purpose: 'Governs conditional holding and release of funds or source materials by an escrow agent.',
    department: 'Finance',
    roleA: 'Depositor / Buyer',
    roleB: 'Beneficiary / Seller',
    eSignEligibility: 'conditional_review',
    draftingNote: 'Verify RBI/banking and KYC rules for financial escrow agents and clear objective release triggers.',
    supportingDocuments: ['Underlying transaction contract', 'Escrow agent KYC/authorisation', 'Release trigger checklist'],
    informationToCollect: ['Depositor, beneficiary and escrow agent details', 'Escrow property/funds and account details', 'Release conditions and verification evidence', 'Dispute hold and interpleader procedure', 'Escrow fees, taxes and termination'],
  },
  {
    slug: 'regulated-sector-compliance-undertaking',
    categorySlug: 'insurance-regulated',
    name: 'Regulated Sector Compliance Undertaking',
    purpose: 'Confirms sector-specific licensing, safety, food, or financial regulatory compliance between counterparties.',
    department: 'Legal',
    eSignEligibility: 'conditional_review',
    draftingNote: 'Align with applicable RBI, FSSAI, IRDAI, SEBI, or sectoral licensing statutes; requires specialist legal review.',
    supportingDocuments: ['Active statutory licences/certificates', 'Compliance audit report', 'Authorised signatory resolution'],
    informationToCollect: ['Regulated entity and counterparty details', 'Applicable sector and statutory licence numbers', 'Compliance obligations, reporting and audit rights', 'Breach notification and indemnity limits', 'Term and regulatory termination triggers'],
  },
];

// 16. Custom Agreement (Not Listed)
const CUSTOM_AGREEMENT_DEFINITION: AgreementTypeDefinition = {
  slug: 'custom-agreement',
  categorySlug: 'custom',
  name: 'Custom Agreement (Not Listed)',
  purpose: 'Create a custom agreement not covered by the 15 handbook categories, with user-defined clauses, parties, schedules, and safeguards.',
  templateVersion: '1.0',
  department: 'Legal',
  requiresLegalReview: true,
  eSignEligibility: 'conditional_review',
  draftingNote: 'Custom agreements have not been pre-reviewed for a specific statutory category. Ensure all material terms, stamp duty, registration, and e-signature eligibility are reviewed by legal counsel before execution.',
  stampDutyNote: 'Verify applicable state stamp duty based on the substance of your custom transaction.',
  registrationNote: 'Confirm whether registration or witness attestation is required under applicable law.',
  supportingDocuments: ['Any relevant schedule, quotation, specification, or authority proof'],
  informationToCollect: ['Custom Agreement Title & Category Label', 'Parties & Legal Capacities', 'Purpose & Subject Matter', 'Custom Clauses & Obligations', 'Commercial & Time Terms', 'Termination & Dispute Resolution'],
  isCustom: true,
  sections: [
    {
      id: 'custom_identity',
      title: 'Custom Agreement Identity & Jurisdiction',
      fields: [
        { key: 'document_title', label: 'Custom Agreement Title', type: 'text', required: true, placeholder: 'e.g. Co-Branding & Revenue Share Agreement' },
        { key: 'custom_category_label', label: 'Custom Category / Domain', type: 'text', required: true, placeholder: 'e.g. Strategic Partnership' },
        { key: 'reference_number', label: 'Reference / Internal Code', type: 'text' },
        { key: 'jurisdiction', label: 'Governing Jurisdiction', type: 'dropdown', required: true, defaultValue: 'India', options: ['India', 'International / Cross-Border'] },
        { key: 'state_name', label: 'State / Union Territory', type: 'dropdown', required: true, defaultValue: 'Karnataka', options: INDIAN_STATES_AND_UT },
        { key: 'language', label: 'Agreement Language', type: 'dropdown', required: true, defaultValue: 'English', options: ['English', 'Hindi', 'Telugu', 'Kannada', 'Tamil'] },
        { key: 'effective_date', label: 'Effective Date', type: 'date', required: true },
      ],
    },
    buildPartiesSection('First Party', 'Second Party'),
    {
      id: 'custom_clauses_terms',
      title: 'Custom Scope, Clauses & Commercial Terms',
      fields: [
        { key: 'custom_purpose', label: 'Purpose & Background', type: 'textarea', required: true, placeholder: 'Describe the purpose and background of this agreement...' },
        {
          key: 'custom_clauses',
          label: 'Custom Clauses / Sections',
          type: 'repeatable',
          required: true,
          minItems: 1,
          maxItems: 25,
          defaultValue: [{ clause_title: 'Scope of Obligations', clause_body: '' }],
          itemFields: [
            { key: 'clause_title', label: 'Clause Heading', type: 'text', required: true },
            { key: 'clause_body', label: 'Clause Text / Obligations', type: 'textarea', required: true },
          ],
        },
        { key: 'has_commercial_consideration', label: 'Includes Payment / Financial Consideration', type: 'checkbox', defaultValue: true },
        {
          key: 'total_contract_value',
          label: 'Total Fee / Consideration Amount',
          type: 'currency',
          visibleWhen: { fieldKey: 'has_commercial_consideration', operator: 'truthy' },
        },
        {
          key: 'payment_terms_summary',
          label: 'Payment Schedule & Tax Treatment',
          type: 'textarea',
          visibleWhen: { fieldKey: 'has_commercial_consideration', operator: 'truthy' },
        },
        { key: 'term_duration', label: 'Term / Duration & Renewal', type: 'text', defaultValue: '12 months' },
        { key: 'termination_notice', label: 'Termination & Notice Period', type: 'textarea', defaultValue: 'Either party may terminate upon 30 days prior written notice or immediately for uncured material breach.' },
      ],
    },
    buildExecutionSection(false),
  ],
};

export const AGREEMENT_TYPE_CATALOG: AgreementTypeDefinition[] = [
  ...HANDBOOK_SEEDS.map(buildTypeDefinition),
  CUSTOM_AGREEMENT_DEFINITION,
];

export function getAgreementCatalogSummary() {
  return {
    categories: AGREEMENT_CATEGORIES,
    types: AGREEMENT_TYPE_CATALOG.map((t) => ({
      slug: t.slug,
      categorySlug: t.categorySlug,
      name: t.name,
      purpose: t.purpose,
      templateVersion: t.templateVersion,
      department: t.department,
      requiresLegalReview: t.requiresLegalReview,
      eSignEligibility: t.eSignEligibility,
      isCustom: Boolean(t.isCustom),
    })),
  };
}

export function getAgreementTypeSchema(typeSlug: string): AgreementTypeDefinition | undefined {
  return AGREEMENT_TYPE_CATALOG.find((t) => t.slug === typeSlug);
}
