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

export function renderShareholdersTemplate(ctx: StructuredTemplateContext): string {
  const d = ctx.data;
  const companyDetails = pickField(
    d,
    ['sha_company_details', 'info_company_details_and_share_capital'],
    'Company Legal Name, CIN, Registered Office & Share Capital Structure',
  );
  const holdingsClasses = pickField(
    d,
    ['sha_shareholding_classes', 'info_shareholders_holdings_and_classes'],
    'Shareholders, Shareholding Percentages & Share Classes',
  );
  const boardReserved = pickField(
    d,
    ['sha_board_reserved_matters', 'info_board_composition_and_reserved_matters'],
    'Board Composition, Quorum & Affirmative / Reserved Matters',
  );
  const infoInspection = pickField(
    d,
    ['sha_information_rights', 'info_information_and_inspection_rights'],
    'Financial Reporting, Information & Inspection Rights',
  );
  const rofrTagDrag = pickField(
    d,
    ['sha_transfer_rights', 'info_transfer_restrictions_rofr_tag_drag_rights'],
    'Share Transfer Restrictions, Lock-In, ROFR, Tag-Along & Drag-Along',
  );
  const preEmptionApplicable = d.sha_pre_emption_applicable !== false;
  const preEmptionDilution = pickField(
    d,
    ['sha_pre_emption_dilution', 'info_pre_emption_and_dilution'],
    'Pre-Emptive Rights & Anti-Dilution Protections',
  );
  const dividendsExit = pickField(
    d,
    ['sha_dividends_exit', 'info_dividends_and_exit'],
    'Dividend Policy & Liquidity / Exit Mechanisms',
  );
  const deadlockMechanism = pickOptionalField(d, ['sha_deadlock_mechanism']);
  const deadlockDefault = pickField(
    d,
    ['sha_deadlock_default', 'info_deadlock_default_and_dispute_resolution'],
    'Deadlock Resolution & Event of Default Consequences',
  );
  const confidentialityExec = pickOptionalField(d, ['info_confidentiality_and_execution']);

  const lines: string[] = [...buildDocumentHeader(ctx)];

  lines.push('RECITALS');
  lines.push(
    'WHEREAS, the Shareholders hold shares in the Company and wish to regulate their mutual rights, governance thresholds, share transfer restrictions, and exit mechanisms in relation to the Company;',
  );
  lines.push(
    'WHEREAS, the Parties acknowledge that key governance and transfer restrictions must be incorporated into the Company’s Articles of Association ("AoA") to ensure enforceability under the Companies Act, 2013;',
  );
  lines.push('NOW, THEREFORE, the Parties agree as follows:');
  lines.push('');

  let c = 1;
  lines.push(...buildPartiesIdentificationBlock(ctx, c++));

  lines.push(`${c++}. COMPANY PARTICULARS, SHARE CAPITAL AND CAP TABLE`);
  lines.push(`2.1 Company & Capital Structure: ${companyDetails}.`);
  lines.push(`2.2 Shareholders, Holdings & Classes: ${holdingsClasses}.`);
  lines.push('');

  lines.push(`${c++}. BOARD COMPOSITION, VOTING AND RESERVED MATTERS`);
  lines.push(`3.1 Board Governance & Reserved Matters: ${boardReserved}.`);
  lines.push(
    '3.2 AoA Consistency Requirement: No Reserved Matter shall be approved without the required affirmative vote, and the Parties shall procure amendment of the Articles of Association to mirror these governance protections.',
  );
  lines.push('');

  lines.push(`${c++}. INFORMATION AND INSPECTION RIGHTS`);
  lines.push(`4.1 Reporting & Inspection: ${infoInspection}.`);
  lines.push('');

  lines.push(`${c++}. SHARE TRANSFER RESTRICTIONS, ROFR, TAG-ALONG AND DRAG-ALONG`);
  lines.push(`5.1 Transfer Mechanics: ${rofrTagDrag}.`);
  lines.push(
    '5.2 Any transfer attempted in breach of this Clause shall be void ab initio and the Company shall refuse to register such transfer.',
  );
  lines.push('');

  lines.push(`${c++}. PRE-EMPTION RIGHTS AND ANTI-DILUTION`);
  if (preEmptionApplicable) {
    lines.push(`6.1 Pro-Rata Pre-Emption & Anti-Dilution: ${preEmptionDilution}.`);
  } else {
    lines.push(
      `6.1 Pre-Emption Waived / Custom Allocation: Pre-emptive rights are not enabled by default; specific dilution terms: ${preEmptionDilution}.`,
    );
  }
  lines.push('');

  lines.push(`${c++}. DIVIDEND POLICY AND EXIT RIGHTS`);
  lines.push(`7.1 Dividends & Exit: ${dividendsExit}.`);
  lines.push('');

  lines.push(`${c++}. DEADLOCK RESOLUTION AND EVENTS OF DEFAULT`);
  lines.push(
    `8.1 Deadlock & Default: ${deadlockDefault}${deadlockMechanism ? ` (Selected Deadlock Mechanism: ${deadlockMechanism})` : ''}.`,
  );
  lines.push('');

  lines.push(`${c++}. CONFIDENTIALITY AND NON-CONFLICT WITH MANDATORY LAW`);
  lines.push(
    `9.1 Confidentiality: ${confidentialityExec || 'Each Shareholder shall keep Company proprietary and shareholder terms confidential, except for disclosures to regulators, auditors, or bona fide prospective transferees under NDA.'}`,
  );
  lines.push(
    '9.2 Statutory Priority: Nothing in this Agreement shall override mandatory provisions of the Companies Act, 2013, FEMA pricing guidelines (for non-resident investors), or SEBI regulations where applicable.',
  );
  lines.push('');

  lines.push(...buildNoticesClause(ctx, c++));
  lines.push(...buildGoverningLawAndDisputeClause(ctx, c++));
  lines.push(...buildAnnexuresBlock(ctx, c++, ctx.schema.supportingDocuments));
  lines.push(...buildExecutionAndWitnessBlocks(ctx));
  return lines.join('\n');
}
