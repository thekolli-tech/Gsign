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

export function renderAppointmentLetterTemplate(ctx: StructuredTemplateContext): string {
  const d = ctx.data;
  const roleDetails = pickField(
    d,
    ['appt_role_details', 'info_appointment_date_role_and_location'],
    'Appointment Date, Designation & Place of Posting',
  );
  const probationApplicable = d.appt_probation_applicable !== false;
  const probationMonths = pickOptionalField(d, ['appt_probation_months']) || '6';
  const probationTerms = pickField(
    d,
    ['appt_probation_terms', 'info_probation_confirmation'],
    'Probation & Confirmation Terms',
  );
  const compensation = pickField(
    d,
    ['appt_compensation', 'info_compensation_and_benefits'],
    'Compensation, Allowances & Statutory Benefits',
  );
  const workingLeave = pickField(
    d,
    ['appt_working_leave', 'info_working_hours_leave_and_policies'],
    'Working Hours, Leave Rules & Policy Compliance',
  );
  const confIp = pickField(
    d,
    ['appt_conf_ip', 'info_confidentiality_ip_and_conduct'],
    'Confidentiality, IP & Employee Conduct',
  );
  const noticeDays = pickOptionalField(d, ['appt_notice_period_days']);
  const noticeTermination = pickField(
    d,
    ['appt_notice_termination', 'info_notice_termination'],
    'Notice Period & Termination Conditions',
  );
  const employeeIdCode = pickOptionalField(d, ['appt_employee_code', 'info_employee_employer_identity']);

  const lines: string[] = [...buildDocumentHeader(ctx)];

  lines.push('LETTER OF APPOINTMENT');
  lines.push(
    `Further to your acceptance of our Offer of Employment, we are pleased to formally confirm your appointment with the Employer effective from the appointment date recorded below.${employeeIdCode ? ` Employee / Identity Ref: ${employeeIdCode}.` : ''}`,
  );
  lines.push('');

  let c = 1;
  lines.push(...buildPartiesIdentificationBlock(ctx, c++));

  lines.push(`${c++}. APPOINTMENT DATE, DESIGNATION AND POSTING`);
  lines.push(`2.1 Appointment Particulars: ${roleDetails}.`);
  lines.push(
    '2.2 The Employer may, based on operational requirements and with reasonable notice, assign duties or transfer location in accordance with company policy and applicable employment law.',
  );
  lines.push('');

  lines.push(`${c++}. PROBATION AND CONFIRMATION OF SERVICE`);
  if (probationApplicable) {
    lines.push(
      `3.1 Probation Period: ${probationMonths} months unless confirmed earlier or extended in writing. Specific Probation/Confirmation Terms: ${probationTerms}.`,
    );
  } else {
    lines.push(`3.1 Confirmation Status: ${probationTerms}.`);
  }
  lines.push('');

  lines.push(`${c++}. REMUNERATION, ALLOWANCES AND STATUTORY BENEFITS`);
  lines.push(
    `4.1 Compensation Package: ${compensation}. All payments are subject to applicable statutory deductions and employer contributions.`,
  );
  lines.push('');

  lines.push(`${c++}. WORKING HOURS, LEAVE AND HANDBOOK POLICIES`);
  lines.push(`5.1 Hours, Leave & Governance: ${workingLeave}.`);
  lines.push('');

  lines.push(`${c++}. CONFIDENTIALITY, INTELLECTUAL PROPERTY AND CONDUCT`);
  lines.push(`6.1 Confidentiality, IP & Conduct: ${confIp}.`);
  lines.push('');

  lines.push(`${c++}. NOTICE PERIOD AND TERMINATION`);
  lines.push(
    `7.1 Separation Terms: ${noticeTermination}${noticeDays ? ` (Applicable Notice Period: ${noticeDays} days).` : '.'}`,
  );
  lines.push(
    '7.2 Upon cessation of employment, the Employee shall return all company assets, access credentials, and records prior to full-and-final settlement.',
  );
  lines.push('');

  lines.push(...buildNoticesClause(ctx, c++));
  lines.push(...buildGoverningLawAndDisputeClause(ctx, c++));
  lines.push(...buildAnnexuresBlock(ctx, c++, ctx.schema.supportingDocuments));
  lines.push(
    ...buildExecutionAndWitnessBlocks(
      ctx,
      'EMPLOYEE ACKNOWLEDGEMENT: I have read, understood, and accept the terms of this Appointment Letter.',
    ),
  );
  return lines.join('\n');
}
