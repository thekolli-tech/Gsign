import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DynamicBuilderService, isFieldVisible } from './dynamic-builder.service';
import { AGREEMENT_CATEGORIES, AGREEMENT_TYPE_CATALOG } from './handbook-catalog';

describe('Dynamic Agreement Builder (15 Handbook Categories + Custom Agreement)', () => {
  const makeService = () => {
    const mockDb: any = {
      executeWithTenantContext: jest.fn(async (_tid: string, fn: any) =>
        fn({
          query: jest.fn(async (sql: string, params: any[] = []) => {
            if (sql.includes('INSERT INTO agreement_builder_drafts')) {
              return {
                rows: [
                  {
                    id: 'draft-1',
                    tenant_id: params[0],
                    category_slug: params[2],
                    type_slug: params[3],
                    is_custom: params[4],
                    custom_title: params[5],
                    status: 'Draft',
                    form_data: JSON.parse(params[11]),
                    supporting_attachments: JSON.parse(params[12]),
                    generated_content: params[13],
                  },
                ],
              };
            }
            if (sql.includes('SELECT * FROM agreement_builder_drafts')) {
              if (params[1] === 'tenant-B') return { rows: [] };
              return {
                rows: [
                  {
                    id: 'draft-1',
                    tenant_id: 'tenant-A',
                    category_slug: 'rental-lease',
                    type_slug: 'basic-house-rental-agreement',
                    status: 'Draft',
                    form_data: { document_title: 'Flat Rental' },
                  },
                ],
              };
            }
            return { rows: [] };
          }),
        }),
      ),
    };
    const mockAgreementsService: any = {
      createAgreement: jest.fn(async (_tid: string, _u: any, dto: any) => ({
        uuid: 'ag-uuid-1',
        id: 'AGR-2026-0001',
        status: dto.initial_status || 'Draft',
        templateType: dto.template_type,
      })),
    };
    return {
      service: new DynamicBuilderService(mockDb, mockAgreementsService),
      mockAgreementsService,
    };
  };

  it('exposes all 15 handbook categories plus Custom Agreement (16 total) and all 90 types', () => {
    const { service } = makeService();
    const catalog = service.getCatalog();
    expect(catalog.categories).toHaveLength(16);
    expect(AGREEMENT_CATEGORIES.filter((c) => !c.isCustomCategory)).toHaveLength(15);
    expect(catalog.types).toHaveLength(AGREEMENT_TYPE_CATALOG.length);
    expect(catalog.types.length).toBeGreaterThanOrEqual(90);

    const rentalTypes = catalog.types.filter((t) => t.categorySlug === 'rental-lease');
    expect(rentalTypes).toHaveLength(12);
    expect(rentalTypes.map((t) => t.name)).toContain('Basic House Rental Agreement');
    expect(rentalTypes.map((t) => t.name)).toContain('Leave and License Agreement');
    expect(catalog.types.some((t) => t.slug === 'custom-agreement' && t.isCustom)).toBe(true);
  });

  it('returns distinct dynamic schemas for Rental, NDA, Employment, and Custom Agreement', () => {
    const { service } = makeService();
    const rental = service.getTypeSchema('basic-house-rental-agreement');
    const nda = service.getTypeSchema('non-disclosure-agreement-nda');
    const emp = service.getTypeSchema('employment-agreement');
    const custom = service.getTypeSchema('custom-agreement');

    expect(rental.sections.some((s) => s.id === 'rental_financial_property')).toBe(true);
    expect(nda.sections.some((s) => s.id === 'rental_financial_property')).toBe(false);
    expect(emp.department).toBe('HR');
    expect(custom.isCustom).toBe(true);
    expect(() => service.getTypeSchema('non-existent-type')).toThrow(NotFoundException);
  });

  it('evaluates conditional fields accurately (interest-bearing loan, security deposit, company entity, witness)', () => {
    const { service } = makeService();
    const loanSchema = service.getTypeSchema('loan-agreement');

    const baseLoanData: Record<string, any> = {
      document_title: 'Business Bridge Loan',
      jurisdiction: 'India',
      state_name: 'Karnataka',
      language: 'English',
      effective_date: '2026-12-07',
      parties: [
        { role: 'Lender', entity_type: 'Individual', legal_name: 'Ramesh Rao', email: 'r@example.com', address: 'BLR' },
        { role: 'Borrower', entity_type: 'Company', legal_name: 'Acme Pvt Ltd', email: 'b@example.com', address: 'BLR', company_cin: 'U12345KA', authorised_rep_name: 'Anita', authority_source: 'Board Resolution' },
      ],
      principal_amount: 500000,
      disbursement_date: '2026-12-10',
      interest_bearing: true,
      interest_rate_percent: '', // Missing while interest_bearing = true!
      guarantor_required: true,
      guarantor_name: '', // Missing while guarantor_required = true!
      dispute_resolution: 'Arbitration (Arbitration & Conciliation Act, 1996)',
      dispute_city: 'Bengaluru',
      legal_review_confirmed: true,
    };

    const errsWhenTrue = service.validateFormData(loanSchema, baseLoanData);
    expect(errsWhenTrue.some((e) => e.includes('Annual Interest Rate'))).toBe(true);
    expect(errsWhenTrue.some((e) => e.includes('Guarantor Full Legal Name'))).toBe(true);

    const errsWhenFalse = service.validateFormData(loanSchema, {
      ...baseLoanData,
      interest_bearing: false,
      guarantor_required: false,
      info_lender_borrower_legal_details_and_capacity: 'Verified',
      info_principal_amount_currency_and_disbursement_date_method: 'NEFT',
      info_purpose_and_conditions_precedent: 'Working capital',
    });
    expect(errsWhenFalse.some((e) => e.includes('Annual Interest Rate'))).toBe(false);
    expect(errsWhenFalse.some((e) => e.includes('Guarantor Full Legal Name'))).toBe(false);

    expect(isFieldVisible({ fieldKey: 'entity_type', operator: 'in', value: ['Company', 'LLP'] }, { entity_type: 'Company' })).toBe(true);
    expect(isFieldVisible({ fieldKey: 'entity_type', operator: 'in', value: ['Company', 'LLP'] }, { entity_type: 'Individual' })).toBe(false);
  });

  it('generates populated draft with repeatable parties, properties, attachments, and witness blocks', () => {
    const { service } = makeService();
    const att = service.processAttachment(
      { originalname: 'ownership-deed.pdf', mimetype: 'application/pdf', size: 128, buffer: Buffer.from('pdf-bytes') },
      'Landlord ownership proof',
    );

    const generated = service.generateDraft({
      typeSlug: 'basic-house-rental-agreement',
      supportingAttachments: [att],
      formData: {
        document_title: 'Residential Rental — Indiranagar',
        jurisdiction: 'India',
        state_name: 'Karnataka',
        language: 'English',
        effective_date: '2026-12-07',
        parties: [
          { role: 'Landlord', entity_type: 'Individual', legal_name: 'Suresh Nair', email: 's@example.com', address: '12th Main, BLR' },
          { role: 'Tenant', entity_type: 'Individual', legal_name: 'Kavya Menon', email: 'k@example.com', address: '4th Block, BLR' },
        ],
        properties: [
          { property_address: 'Flat 302, Indiranagar, Bengaluru', unit_number: '302', area_sqft: '1450', permitted_use: 'Residential' },
        ],
        monthly_rent: 35000,
        rent_due_date: 5,
        has_security_deposit: true,
        security_deposit_amount: 150000,
        notice_period_days: 60,
        witness_required: true,
        witnesses: [{ witness_name: 'Vikram Shetty', witness_address: 'Bengaluru' }],
        dispute_resolution: 'Courts of competent jurisdiction',
        dispute_city: 'Bengaluru',
        legal_review_confirmed: true,
        info_identity_details_as_lawfully_required: 'Verified',
        info_complete_property_address_unit_number_area_and_p: 'Flat 302',
        info_tenancy_commencement_and_end_date: '2026-12-07 to 2027-11-06',
      },
    });

    expect(generated.generatedContent).toContain('RESIDENTIAL RENTAL — INDIRANAGAR');
    expect(generated.generatedContent).toContain('Suresh Nair');
    expect(generated.generatedContent).toContain('Kavya Menon');
    expect(generated.generatedContent).toContain('Flat 302, Indiranagar, Bengaluru');
    expect(generated.generatedContent).toContain('INR 35000');
    expect(generated.generatedContent).toContain('Security Deposit: INR 150000');
    expect(generated.generatedContent).toContain('ownership-deed.pdf');
    expect(generated.generatedContent).toContain('Vikram Shetty');
  });

  it('supports Custom Agreement generation and enforces IT Act First Schedule e-sign safeguard', async () => {
    const { service, mockAgreementsService } = makeService();
    const customGen = service.generateDraft({
      typeSlug: 'custom-agreement',
      formData: {
        document_title: 'Co-Marketing Alliance',
        custom_category_label: 'Strategic Growth',
        jurisdiction: 'India',
        state_name: 'Maharashtra',
        language: 'English',
        effective_date: '2026-12-07',
        parties: [
          { role: 'First Party', entity_type: 'Company', legal_name: 'Alpha Ltd', email: 'a@alpha.in', address: 'Mumbai', company_cin: 'U9999MH', authorised_rep_name: 'Director' },
          { role: 'Second Party', entity_type: 'Company', legal_name: 'Beta LLP', email: 'b@beta.in', address: 'Pune', company_cin: 'AAB-1234', authorised_rep_name: 'Partner' },
        ],
        custom_purpose: 'Joint webinar series and lead sharing.',
        custom_clauses: [{ clause_title: 'Revenue Split', clause_body: '50/50 split on qualified net revenue.' }],
        dispute_resolution: 'Courts of competent jurisdiction',
        dispute_city: 'Mumbai',
        legal_review_confirmed: true,
      },
    });
    expect(customGen.generatedContent).toContain('CO-MARKETING ALLIANCE');
    expect(customGen.generatedContent).toContain('REVENUE SPLIT');
    expect(customGen.generatedContent).toContain('50/50 split on qualified net revenue.');

    // Excluded IT Act instrument (Sale Deed) cannot be dispatched for e-sign directly
    await expect(
      service.finalizeToAgreement('tenant-A', { id: 'u1', email: 'u1@example.com' }, {
        typeSlug: 'sale-deed',
        initialStatus: 'Awaiting signature',
        formData: {
          document_title: 'Property Sale Deed',
          jurisdiction: 'India',
          state_name: 'Karnataka',
          language: 'English',
          effective_date: '2026-12-07',
          parties: [
            { role: 'Seller', entity_type: 'Individual', legal_name: 'A', email: 'a@example.com', address: 'BLR' },
            { role: 'Buyer', entity_type: 'Individual', legal_name: 'B', email: 'b@example.com', address: 'BLR' },
          ],
          properties: [{ property_address: 'Site 12', survey_khata_no: 'KH-10', area_sqft: '1200', boundaries: 'N/S/E/W' }],
          dispute_resolution: 'Courts of competent jurisdiction',
          dispute_city: 'Bengaluru',
          legal_review_confirmed: true,
          info_transferor_transferee_identities_and_capacity: 'Verified',
          info_detailed_property_schedule_and_boundaries: 'Site 12',
          info_title_and_source_of_ownership: 'Prior Sale Deed',
        },
      }),
    ).rejects.toThrow(BadRequestException);
    expect(mockAgreementsService.createAgreement).not.toHaveBeenCalled();
  });

  it('saves and restores drafts with strict tenant isolation', async () => {
    const { service } = makeService();
    const saved = await service.saveDraft('tenant-A', 'user-1', {
      categorySlug: 'rental-lease',
      typeSlug: 'basic-house-rental-agreement',
      formData: { document_title: 'Flat Rental' },
    });
    expect(saved.id).toBe('draft-1');

    const restored = await service.getDraft('tenant-A', 'draft-1');
    expect(restored.id).toBe('draft-1');

    await expect(service.getDraft('tenant-B', 'draft-1')).rejects.toThrow(NotFoundException);
  });

  it('generates valid drafts for representative agreement types from all 15 categories + Custom', () => {
    const { service } = makeService();
    const categories = service.getCatalog().categories;
    expect(categories).toHaveLength(16);

    for (const cat of categories) {
      const catTypes = AGREEMENT_TYPE_CATALOG.filter((t) => t.categorySlug === cat.slug);
      expect(catTypes.length).toBeGreaterThan(0);
      const rep = catTypes[0];

      // Populate all required fields dynamically
      const data: Record<string, any> = {
        document_title: `${rep.name} Test`,
        custom_category_label: 'Custom Test',
        jurisdiction: 'India',
        state_name: 'Karnataka',
        language: 'English',
        effective_date: '2026-12-07',
        parties: [
          { role: 'Party 1', entity_type: 'Individual', legal_name: 'Alice', email: 'alice@example.com', address: 'BLR' },
          { role: 'Party 2', entity_type: 'Individual', legal_name: 'Bob', email: 'bob@example.com', address: 'BLR' },
        ],
        properties: [{ property_address: 'Site 1', survey_khata_no: 'KH-1', area_sqft: '1000', boundaries: 'N/S/E/W' }],
        principal_amount: 100000,
        disbursement_date: '2026-12-07',
        interest_bearing: false,
        monthly_rent: 20000,
        rent_due_date: 5,
        notice_period_days: 30,
        total_contract_value: 50000,
        custom_purpose: 'Test purpose',
        custom_clauses: [{ clause_title: 'Clause 1', clause_body: 'Obligation 1' }],
        dispute_resolution: 'Courts of competent jurisdiction',
        dispute_city: 'Bengaluru',
        legal_review_confirmed: true,
      };
      for (const sec of rep.sections) {
        if (sec.id === 'handbook_terms') {
          for (const f of sec.fields) {
            if (f.required) data[f.key] = `Sample ${f.label}`;
          }
        }
      }

      const generated = service.generateDraft({ typeSlug: rep.slug, formData: data });
      expect(generated.typeSlug).toBe(rep.slug);
      expect(generated.generatedContent).toContain(rep.name);
      expect(generated.generatedContent).toContain('IMPORTANT DRAFTING & LEGAL REVIEW NOTICE');
    }
  });
});
