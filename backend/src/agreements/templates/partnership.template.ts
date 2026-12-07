import {
  buildAnnexuresBlock,
  buildDocumentHeader,
  buildExecutionAndWitnessBlocks,
  buildGoverningLawAndDisputeClause,
  buildNoticesClause,
  buildPartiesIdentificationBlock,
  pickField,
  pickOptionalField,
  StructuredTemplateContext,
} from './template.types';

export function renderPartnershipTemplate(ctx: StructuredTemplateContext): string {
  const d = ctx.data;
  const firmParticulars = pickField(
    d,
    ['part_firm_details', 'info_firm_name_business_principal_place_and_commenceme'],
    'Firm Name, Business Objects, Principal Place & Commencement Date',
  );
  const capitalContributions = pickField(
    d,
    ['part_capital_contributions', 'info_partner_identities_capital_and_contributions'],
    'Partner Capital Contributions & Valuation',
  );
  const profitSharingRatio = pickField(
    d,
    ['part_profit_loss_ratio', 'info_profit_loss_sharing_ratio'],
    'Profit and Loss Sharing Ratio',
  );
  const rolesAuthority = pickField(
    d,
    ['part_roles_authority', 'info_roles_authority_and_decision_thresholds'],
    'Management Roles, Signing Authority & Decision Thresholds',
  );
  const bankingAudit = pickField(
    d,
    ['part_banking_accounting', 'info_banking_accounting_audit_and_drawings'],
    'Bank Operation, Books of Account, Audit & Partner Drawings',
  );
  const withdrawalNoticeDays = pickOptionalField(d, ['part_withdrawal_notice_days']) || '60';
  const admissionExit = pickField(
    d,
    ['part_admission_exit', 'info_admission_retirement_death_and_expulsion'],
    'Admission, Retirement, Death & Expulsion of Partners',
  );
  const nonCompeteApplicable = d.part_non_compete_applicable !== false;
  const confRestrictive = pickField(
    d,
    ['part_conf_non_compete', 'info_non_compete_confidentiality_subject_to_law'],
    'Confidentiality & Lawful Non-Compete Covenants',
  );
  const dissolutionTerms = pickField(
    d,
    ['part_dissolution_terms', 'info_dispute_resolution_dissolution_and_asset_distri'],
    'Dissolution Grounds, Winding Up & Asset Distribution',
  );
  const registrationParticulars = pickOptionalField(d, ['info_execution_and_registration_particulars']);

  const lines: string[] = [...buildDocumentHeader(ctx)];

  lines.push('RECITALS');
  lines.push(
    'WHEREAS, the Partners desire to associate themselves as partners in a partnership business to share profits and losses on the terms set forth in this Partnership Deed / Agreement;',
  );
  lines.push('NOW, THEREFORE, the Partners mutually covenant and agree as follows:');
  lines.push('');

  let c = 1;
  lines.push(...buildPartiesIdentificationBlock(ctx, c++));

  lines.push(`${c++}. FIRM NAME, BUSINESS SCOPE AND PRINCIPAL PLACE OF BUSINESS`);
  lines.push(`2.1 Firm Particulars: ${firmParticulars}.`);
  lines.push(
    '2.2 Registration Note: Review registration requirements under Section 58/69 of the Indian Partnership Act, 1932 (unregistered firms face statutory disabilities on suits) or evaluate LLP incorporation if limited liability is desired.',
  );
  lines.push('');

  lines.push(`${c++}. CAPITAL CONTRIBUTIONS AND PARTNERSHIP PROPERTY`);
  lines.push(`3.1 Capital & Contributions: ${capitalContributions}.`);
  lines.push(
    '3.2 All capital and assets brought into or acquired on behalf of the Firm shall constitute partnership property held exclusively for the Firm.',
  );
  lines.push('');

  lines.push(`${c++}. PROFIT AND LOSS SHARING RATIO`);
  lines.push(`4.1 Sharing Ratio: ${profitSharingRatio}.`);
  lines.push('');

  lines.push(`${c++}. MANAGEMENT, PARTNER AUTHORITY AND DECISION THRESHOLDS`);
  lines.push(`5.1 Roles & Governance Thresholds: ${rolesAuthority}.`);
  lines.push(
    '5.2 No Partner shall pledge the credit of the Firm, stand surety, or borrow beyond the agreed authority threshold without prior written consent of the requisite majority/all Partners.',
  );
  lines.push('');

  lines.push(`${c++}. BANKING, ACCOUNTS, AUDIT AND DRAWINGS`);
  lines.push(`6.1 Banking & Financial Controls: ${bankingAudit}.`);
  lines.push('');

  lines.push(`${c++}. ADMISSION, RETIREMENT, WITHDRAWAL, EXPULSION AND DEATH`);
  lines.push(
    `7.1 Partner Changes & Exit: ${admissionExit} (Voluntary retirement/withdrawal requires at least ${withdrawalNoticeDays} days prior written notice unless waived by all Partners).`,
  );
  lines.push('');

  lines.push(`${c++}. CONFIDENTIALITY AND RESTRICTIVE COVENANTS`);
  lines.push(`8.1 Confidentiality & Conduct: ${confRestrictive}.`);
  if (nonCompeteApplicable) {
    lines.push(
      '8.2 Non-Compete Covenant: During continuation of partnership, no Partner shall carry on a competing business without unanimous consent of the other Partners (enforceable within the statutory exceptions of Section 36/54 of the Indian Partnership Act, 1932 and Section 27 of the Indian Contract Act, 1872).',
    );
  }
  lines.push('');

  lines.push(`${c++}. DISSOLUTION AND ASSET DISTRIBUTION`);
  lines.push(
    `9.1 Dissolution & Winding Up: ${dissolutionTerms}.${registrationParticulars ? ` Registration / Stamp Particulars: ${registrationParticulars}.` : ''}`,
  );
  lines.push('');

  lines.push(...buildNoticesClause(ctx, c++));
  lines.push(...buildGoverningLawAndDisputeClause(ctx, c++));
  lines.push(...buildAnnexuresBlock(ctx, c++, ctx.schema.supportingDocuments));
  lines.push(...buildExecutionAndWitnessBlocks(ctx));
  return lines.join('\n');
}
