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

export function renderNdaTemplate(ctx: StructuredTemplateContext): string {
  const d = ctx.data;
  const mutuality =
    pickOptionalField(d, ['nda_mutuality']) || 'Mutual (Bilateral)';
  const isMutual = !mutuality.toLowerCase().includes('unilateral');
  const purpose = pickField(
    d,
    ['nda_purpose', 'info_purpose_and_permitted_use', 'custom_purpose'],
    'Permitted Purpose for Confidential Disclosure',
  );
  const ciDef = pickField(
    d,
    ['nda_confidential_info_scope', 'info_definition_and_examples_of_confidential_information'],
    'Scope & Examples of Confidential Information',
  );
  const exclusions = pickField(
    d,
    ['nda_exclusions', 'info_exclusions_public_already_known_independently_devel'],
    'Standard Exclusions from Confidentiality',
  );
  const permittedRecipients = pickField(
    d,
    ['nda_permitted_recipients', 'info_permitted_recipients_and_safeguards'],
    'Permitted Recipients & Need-to-Know Safeguards',
  );
  const compelledProcedure = pickField(
    d,
    ['nda_compelled_disclosure', 'info_compelled_disclosure_procedure'],
    'Compelled / Legal Disclosure Notice Procedure',
  );
  const termDuration = pickField(
    d,
    ['nda_term_duration', 'info_term_and_survival_period'],
    'Agreement Term & Confidentiality Survival Period',
  );
  const survivalYears = pickOptionalField(d, ['nda_survival_years']);
  const returnDays = pickOptionalField(d, ['nda_return_destruction_days']) || '15';
  const returnDestruction = pickField(
    d,
    ['nda_return_destruction_terms', 'info_return_destruction_of_information'],
    `Return or destruction within ${returnDays} days of request or termination`,
  );
  const noLicence = pickField(
    d,
    ['nda_no_licence_terms', 'info_no_licence_no_obligation_to_proceed'],
    'No implied licence or obligation to enter into a definitive transaction',
  );
  const remediesNote = pickOptionalField(d, ['nda_remedies_indemnity', 'info_remedies_jurisdiction_and_signatures']);
  const disclosingRef = pickOptionalField(d, ['info_disclosing_and_receiving_parties']);

  const lines: string[] = [...buildDocumentHeader(ctx)];

  // Recitals
  lines.push('RECITALS');
  lines.push(
    isMutual
      ? 'WHEREAS, the Parties wish to explore and evaluate a potential business or technical relationship ("Permitted Purpose") during which each Party ("Disclosing Party") may disclose certain proprietary and confidential information to the other Party ("Receiving Party") on a mutual basis;'
      : 'WHEREAS, the Disclosing Party possesses certain proprietary and confidential information and wishes to disclose the same to the Receiving Party solely for the Permitted Purpose on a unilateral basis;',
  );
  if (disclosingRef) {
    lines.push(`WHEREAS, Party Disclosure Particulars: ${disclosingRef};`);
  }
  lines.push(
    'NOW, THEREFORE, in consideration of the mutual promises and disclosures herein, the Parties agree as follows:',
  );
  lines.push('');

  let c = 1;
  lines.push(
    ...buildPartiesIdentificationBlock(
      ctx,
      c++,
      `This ${ctx.title} ("Agreement") is entered into as of ${ctx.effectiveDate} between:`,
    ),
  );

  lines.push(`${c++}. DEFINITIONS AND INTERPRETATION`);
  lines.push(
    isMutual
      ? '2.1 "Disclosing Party" means either Party disclosing Confidential Information hereunder, and "Receiving Party" means the Party receiving such Confidential Information.'
      : '2.1 "Disclosing Party" means the Party disclosing Confidential Information as identified in Clause 1, and "Receiving Party" means the Party receiving such information.',
  );
  lines.push(`2.2 "Permitted Purpose" means: ${purpose}.`);
  lines.push(`2.3 "Confidential Information" means: ${ciDef}.`);
  lines.push('');

  lines.push(`${c++}. CONFIDENTIALITY OBLIGATIONS AND PERMITTED USE`);
  lines.push(
    `3.1 ${isMutual ? 'Each Receiving Party' : 'The Receiving Party'} shall hold all Confidential Information in strict confidence using at least the same degree of care it uses for its own confidential information (and in no event less than reasonable care), and shall use Confidential Information solely for the Permitted Purpose.`,
  );
  lines.push(
    `3.2 Permitted Recipients & Safeguards: ${permittedRecipients}. The Receiving Party shall remain responsible for any breach by its permitted representatives.`,
  );
  lines.push('');

  lines.push(`${c++}. EXCLUSIONS FROM CONFIDENTIAL INFORMATION`);
  lines.push(
    `4.1 Confidentiality obligations shall not apply to information that the Receiving Party can demonstrate by written records falls within the following exclusions: ${exclusions}.`,
  );
  lines.push(
    '4.2 Protected Statutory Disclosures: Nothing in this Agreement restricts disclosures protected by mandatory whistleblowing, labour, tax, or statutory reporting laws.',
  );
  lines.push('');

  lines.push(`${c++}. COMPELLED DISCLOSURE PROCEDURE`);
  lines.push(
    `5.1 If required by court order, regulatory authority, or applicable law to disclose Confidential Information, the Receiving Party shall follow this procedure: ${compelledProcedure}.`,
  );
  lines.push('');

  lines.push(`${c++}. NO LICENCE, NO WARRANTY, AND NO OBLIGATION TO PROCEED`);
  lines.push(
    `6.1 ${noLicence}. All Confidential Information remains the sole property of the Disclosing Party and is provided on an "as-is" basis without express or implied warranties.`,
  );
  lines.push('');

  lines.push(`${c++}. TERM, SURVIVAL, AND RETURN OR DESTRUCTION`);
  lines.push(
    `7.1 Term & Survival: ${termDuration}${survivalYears ? ` (Confidentiality obligations survive termination/expiry for ${survivalYears} years, and indefinitely for qualifying trade secrets).` : '.'}`,
  );
  lines.push(
    `7.2 Return / Destruction: Upon written request or termination, within ${returnDays} days, the Receiving Party shall comply with: ${returnDestruction}.`,
  );
  lines.push('');

  lines.push(`${c++}. REMEDIES, INDEMNITY AND LIABILITY`);
  lines.push(
    `8.1 Monetary damages may be inadequate for unauthorised disclosure; accordingly, the Disclosing Party may seek injunctive or equitable relief in addition to legal remedies. ${remediesNote ? `Agreed Remedy Terms: ${remediesNote}` : 'Any liquidated damages or liability caps require specialist legal review for enforceability under Section 74 of the Indian Contract Act, 1872.'}`,
  );
  lines.push('');

  lines.push(...buildNoticesClause(ctx, c++));
  lines.push(...buildGoverningLawAndDisputeClause(ctx, c++));
  lines.push(
    ...buildAnnexuresBlock(
      ctx,
      c++,
      ctx.schema.supportingDocuments,
    ),
  );
  lines.push(...buildExecutionAndWitnessBlocks(ctx));
  return lines.join('\n');
}
