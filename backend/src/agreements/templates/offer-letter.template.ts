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

export function renderOfferLetterTemplate(ctx: StructuredTemplateContext): string {
  const d = ctx.data;
  const roleDetails = pickField(
    d,
    ['offer_role_details', 'info_role_location_reporting_manager_and_proposed_star'],
    'Role, Location, Reporting Manager & Proposed Start Date',
  );
  const compensationSummary = pickField(
    d,
    ['offer_compensation_summary', 'info_compensation_structure_and_benefits_summary'],
    'Annual CTC, Fixed/Variable Breakup & Benefits Summary',
  );
  const bgCheckRequired = d.offer_background_check_required !== false;
  const conditionsPrecedent = pickField(
    d,
    ['offer_conditions_precedent', 'info_conditions_precedent_background_checks'],
    'Conditions Precedent & Background Verification',
  );
  const validityDeadline = pickField(
    d,
    ['offer_acceptance_deadline', 'info_offer_validity_and_acceptance_deadline'],
    'Offer Validity & Acceptance Deadline',
  );
  const joiningDocs = pickField(
    d,
    ['offer_joining_documents', 'info_documents_required_before_joining'],
    'Pre-Joining Onboarding Documents Checklist',
  );
  const partyParticulars = pickOptionalField(d, ['info_employer_and_candidate_details']);

  const lines: string[] = [...buildDocumentHeader(ctx)];

  lines.push('PREAMBLE / OFFER STATEMENT');
  lines.push(
    'Dear Candidate, further to our discussions and evaluation, the Employer is pleased to extend this formal Offer of Employment on the terms summarised below, subject to execution of the formal Employment / Appointment Agreement upon joining.',
  );
  if (partyParticulars) {
    lines.push(`Offer Particulars: ${partyParticulars}`);
  }
  lines.push('');

  let c = 1;
  lines.push(...buildPartiesIdentificationBlock(ctx, c++));

  lines.push(`${c++}. POSITION, WORK LOCATION AND PROPOSED JOINING DATE`);
  lines.push(`2.1 Position Details: ${roleDetails}.`);
  lines.push('');

  lines.push(`${c++}. COMPENSATION STRUCTURE AND BENEFITS SUMMARY`);
  lines.push(
    `3.1 Proposed Remuneration: ${compensationSummary}. Detailed salary break-up, tax deductions, and statutory benefits (PF/ESIC/gratuity where applicable) will be governed by the definitive Employment Agreement and company payroll policy.`,
  );
  lines.push('');

  lines.push(`${c++}. CONDITIONS PRECEDENT AND VERIFICATION`);
  if (bgCheckRequired) {
    lines.push(
      `4.1 Background & Reference Verification: This Offer is expressly conditional upon: ${conditionsPrecedent}. If any discrepancy or material misrepresentation is discovered, the Employer reserves the right to withdraw this Offer.`,
    );
  } else {
    lines.push(`4.1 Conditions Precedent: ${conditionsPrecedent}.`);
  }
  lines.push('');

  lines.push(`${c++}. DOCUMENTS REQUIRED PRIOR TO JOINING`);
  lines.push(`5.1 Pre-Joining Submissions: ${joiningDocs}.`);
  lines.push('');

  lines.push(`${c++}. OFFER VALIDITY, ACCEPTANCE AND RELATIONSHIP WITH EMPLOYMENT AGREEMENT`);
  lines.push(`6.1 Acceptance Window: ${validityDeadline}.`);
  lines.push(
    '6.2 Non-Conflict Clause: Upon joining, the definitive Employment Agreement / Appointment Letter shall govern the employment relationship; this Offer Letter shall not override mandatory labour laws or mutually executed definitive terms.',
  );
  lines.push('');

  lines.push(`${c++}. CONFIDENTIALITY OF OFFER TERMS`);
  lines.push(
    '7.1 Both Parties shall treat the commercial compensation and internal terms of this Offer Letter as confidential, except for disclosures required by law or to professional/family advisors.',
  );
  lines.push('');

  lines.push(...buildNoticesClause(ctx, c++));
  lines.push(...buildGoverningLawAndDisputeClause(ctx, c++));
  lines.push(...buildAnnexuresBlock(ctx, c++, ctx.schema.supportingDocuments));
  lines.push(
    ...buildExecutionAndWitnessBlocks(
      ctx,
      'CANDIDATE ACCEPTANCE: I accept this Offer of Employment on the terms stated above and confirm my proposed joining date.',
    ),
  );
  return lines.join('\n');
}
