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

export function renderDpaTemplate(ctx: StructuredTemplateContext): string {
  const d = ctx.data;
  const roles = pickField(
    d,
    ['dpa_roles_summary', 'info_controller_processor_roles_and_parties'],
    'Controller / Data Fiduciary and Processor Roles',
  );
  const subjectDurationPurpose = pickField(
    d,
    ['dpa_processing_purpose', 'info_processing_subject_matter_duration_and_purpose'],
    'Processing Subject Matter, Duration & Specific Purpose',
  );
  const dataCategories = pickField(
    d,
    ['dpa_data_categories', 'info_data_categories_and_data_subject_groups'],
    'Categories of Personal Data & Data Subject / Principal Groups',
  );
  const instructions = pickField(
    d,
    ['dpa_documented_instructions', 'info_documented_instructions_and_confidentiality'],
    'Documented Instructions & Personnel Confidentiality',
  );
  const securityControls = pickField(
    d,
    ['dpa_security_controls', 'info_security_controls_and_incident_notification'],
    'Technical/Organisational Security Controls & Breach Notification SLA',
  );
  const breachHours = pickOptionalField(d, ['dpa_breach_notification_hours']) || '48';
  const subprocessorsAllowed = d.dpa_subprocessors_allowed !== false;
  const subprocessorTerms = pickField(
    d,
    ['dpa_subprocessor_terms', 'info_subprocessor_approval_and_flow_down'],
    'Subprocessor Authorisation, Notice & Flow-Down Obligations',
  );
  const rightsAssistance = pickField(
    d,
    ['dpa_rights_assistance', 'info_assistance_with_rights_requests_and_impact_asses'],
    'Data Principal / Subject Rights Assistance & Impact Assessments',
  );
  const crossBorderApplicable = d.dpa_cross_border_applicable === true;
  const transferRetention = pickField(
    d,
    ['dpa_transfer_retention', 'info_cross_border_transfers_and_retention_deletion'],
    'Cross-Border Transfer Safeguards & Retention / Deletion Schedule',
  );
  const retentionDays = pickOptionalField(d, ['dpa_retention_deletion_days']) || '30';
  const auditLiability = pickField(
    d,
    ['dpa_audit_liability', 'info_audit_liability_and_termination'],
    'Audit Rights, Liability & Termination',
  );

  const lines: string[] = [...buildDocumentHeader(ctx)];

  lines.push('RECITALS');
  lines.push(
    'WHEREAS, the Controller / Data Fiduciary ("Controller") engages the Processor ("Processor") to process certain personal data in connection with the underlying commercial services agreement ("Principal Agreement"), and the Parties enter into this Data Processing Agreement ("DPA") to establish binding privacy, security, and regulatory safeguards;',
  );
  lines.push('NOW, THEREFORE, the Parties agree as follows:');
  lines.push('');

  let c = 1;
  lines.push(...buildPartiesIdentificationBlock(ctx, c++));

  lines.push(`${c++}. ROLES, DEFINITIONS AND STATUTORY SCOPE`);
  lines.push(`2.1 Allocated Processing Roles: ${roles}.`);
  lines.push(
    '2.2 Statutory Compliance Notice: Each Party shall comply with applicable data protection laws (including, as applicable and as notified in force, the Digital Personal Data Protection Act, 2023 ("DPDP Act"), the Information Technology Act, 2000 & SPDI Rules, or applicable international privacy laws). This template does not substitute for a jurisdiction-specific Data Protection Officer or legal compliance review.',
  );
  lines.push('');

  lines.push(`${c++}. SUBJECT MATTER, DURATION, PURPOSE AND DATA CATEGORIES`);
  lines.push(`3.1 Subject Matter, Duration & Purpose: ${subjectDurationPurpose}.`);
  lines.push(`3.2 Data Categories & Data Subjects: ${dataCategories}.`);
  lines.push('');

  lines.push(`${c++}. DOCUMENTED INSTRUCTIONS AND PERSONNEL CONFIDENTIALITY`);
  lines.push(
    `4.1 Instruction-Bound Processing: ${instructions}. The Processor shall process Personal Data strictly on documented instructions from the Controller unless required otherwise by applicable law.`,
  );
  lines.push(
    '4.2 Confidentiality of Personnel: The Processor shall ensure that all personnel authorised to process Personal Data are bound by written confidentiality obligations and receive appropriate privacy training.',
  );
  lines.push('');

  lines.push(`${c++}. TECHNICAL AND ORGANISATIONAL SECURITY CONTROLS & BREACH NOTIFICATION`);
  lines.push(`5.1 Security Measures: ${securityControls}.`);
  lines.push(
    `5.2 Personal Data Breach Notification: Upon becoming aware of a Personal Data breach affecting Controller data, the Processor shall notify the Controller without undue delay and no later than ${breachHours} hours, providing known impact details, containment actions, and reasonable cooperation for regulatory/data-subject notifications.`,
  );
  lines.push('');

  lines.push(`${c++}. SUBPROCESSORS`);
  if (subprocessorsAllowed) {
    lines.push(
      `6.1 Authorised Subprocessing: ${subprocessorTerms}. The Processor shall impose written data protection obligations on every subprocessor no less protective than this DPA and remain fully liable for their performance.`,
    );
  } else {
    lines.push(
      '6.1 Subprocessor Prohibition: The Processor shall not engage any subprocessor for Controller Personal Data without the Controller’s prior express written consent.',
    );
  }
  lines.push('');

  lines.push(`${c++}. ASSISTANCE WITH DATA RIGHTS, IMPACT ASSESSMENTS & CROSS-BORDER TRANSFERS`);
  lines.push(`7.1 Data Subject / Principal Rights & DPIA Assistance: ${rightsAssistance}.`);
  if (crossBorderApplicable) {
    lines.push(
      `7.2 Cross-Border Transfers: ${transferRetention}. Transfers outside the origin jurisdiction shall occur only in compliance with statutory transfer restrictions, adequacy/blacklist notifications, or executed transfer safeguards.`,
    );
  } else {
    lines.push(
      `7.2 Data Localisation / No Unauthorised Cross-Border Transfer: Personal Data shall not be transferred outside the designated jurisdiction without prior written authorisation. Retention/Deletion Note: ${transferRetention}.`,
    );
  }
  lines.push('');

  lines.push(`${c++}. RETENTION, DELETION, AUDITS AND LIABILITY`);
  lines.push(
    `8.1 Return or Deletion: Upon termination of the Principal Agreement or written instruction, the Processor shall delete or return all Personal Data within ${retentionDays} days and certify deletion, unless retention is mandated by law.`,
  );
  lines.push(`8.2 Audits, Liability & Termination: ${auditLiability}.`);
  lines.push('');

  lines.push(...buildNoticesClause(ctx, c++));
  lines.push(...buildGoverningLawAndDisputeClause(ctx, c++));
  lines.push(...buildAnnexuresBlock(ctx, c++, ctx.schema.supportingDocuments));
  lines.push(...buildExecutionAndWitnessBlocks(ctx));
  return lines.join('\n');
}
