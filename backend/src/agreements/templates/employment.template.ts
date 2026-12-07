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

export function renderEmploymentTemplate(ctx: StructuredTemplateContext): string {
  const d = ctx.data;
  const designation = pickField(
    d,
    ['emp_designation', 'info_designation_reporting_line_work_location_and_star'],
    'Designation, Reporting Line, Work Location & Start Date',
  );
  const duties = pickField(
    d,
    ['emp_duties_hours', 'info_duties_working_hours_and_probation'],
    'Duties, Working Hours & Probation Terms',
  );
  const probationApplicable = d.emp_probation_applicable !== false;
  const probationMonths = pickOptionalField(d, ['emp_probation_months']) || '6';
  const compensation = pickField(
    d,
    ['emp_compensation_ctc', 'info_salary_benefits_deductions_and_payment_cycle'],
    'Gross Compensation, Benefits, Statutory Deductions & Payment Cycle',
  );
  const leavePolicy = pickField(
    d,
    ['emp_leave_holidays', 'info_leave_holidays_and_attendance'],
    'Leave Entitlement, Public Holidays & Attendance Rules',
  );
  const confIp = pickField(
    d,
    ['emp_ip_confidentiality', 'info_confidentiality_ip_and_data_security_duties'],
    'Confidentiality, IP Assignment & Data Security Obligations',
  );
  const ipAssign = d.emp_ip_assignment_applicable !== false;
  const conductPolicies = pickField(
    d,
    ['emp_policies_conduct', 'info_policies_conduct_and_disciplinary_process'],
    'Workplace Policies, Code of Conduct & Disciplinary Procedure',
  );
  const noticeDays = pickOptionalField(d, ['emp_notice_period_days']);
  const terminationTerms = pickField(
    d,
    ['emp_termination_terms', 'info_notice_termination_and_final_settlement'],
    'Notice Period, Termination Grounds & Full-and-Final Settlement',
  );
  const partyParticulars = pickOptionalField(d, ['info_employer_legal_entity_and_employee_identity_addre']);

  const lines: string[] = [...buildDocumentHeader(ctx)];

  lines.push('RECITALS');
  lines.push(
    'WHEREAS, the Employer wishes to engage the Employee in the capacity described below, and the Employee agrees to accept such employment subject to the terms, policies, and statutory protections set out in this Agreement;',
  );
  if (partyParticulars) {
    lines.push(`WHEREAS, Employment Onboarding Particulars: ${partyParticulars};`);
  }
  lines.push('NOW, THEREFORE, the Parties agree as follows:');
  lines.push('');

  let c = 1;
  lines.push(...buildPartiesIdentificationBlock(ctx, c++));

  lines.push(`${c++}. APPOINTMENT, DESIGNATION AND WORK LOCATION`);
  lines.push(`2.1 Role & Reporting Particulars: ${designation}.`);
  lines.push(
    '2.2 The Employee represents that all academic, identity, and prior employment records furnished are accurate and that entering this Agreement does not breach any enforceable prior obligation.',
  );
  lines.push('');

  lines.push(`${c++}. DUTIES, WORKING HOURS AND PROBATION`);
  lines.push(`3.1 Duties & Working Hours: ${duties}.`);
  if (probationApplicable) {
    lines.push(
      `3.2 Probationary Period: The Employee shall serve an initial probation period of ${probationMonths} months from the start date (subject to written confirmation or extension in accordance with company policy and applicable labour laws).`,
    );
  } else {
    lines.push(
      '3.2 Confirmed Appointment: Employment commences on a confirmed basis without a separate probationary period.',
    );
  }
  lines.push('');

  lines.push(`${c++}. COMPENSATION, STATUTORY DEDUCTIONS AND BENEFITS`);
  lines.push(
    `4.1 Remuneration Structure: ${compensation}. Statutory deductions (including TDS, Provident Fund, ESIC, and Professional Tax where applicable) shall be made in accordance with prevailing law.`,
  );
  lines.push('');

  lines.push(`${c++}. LEAVE, HOLIDAYS AND ATTENDANCE`);
  lines.push(`5.1 Leave & Attendance: ${leavePolicy}.`);
  lines.push('');

  lines.push(`${c++}. CONFIDENTIALITY, INTELLECTUAL PROPERTY AND DATA SECURITY`);
  lines.push(`6.1 Confidentiality & Security Duties: ${confIp}.`);
  if (ipAssign) {
    lines.push(
      '6.2 Work-Product & IP Assignment: Subject to mandatory statutory exceptions, all inventions, software, designs, and works created by the Employee in the course of employment or using Employer resources shall vest exclusively in the Employer.',
    );
  } else {
    lines.push(
      '6.2 Intellectual Property Ownership: No blanket IP assignment is selected; any IP ownership allocation must be separately documented in writing.',
    );
  }
  lines.push('');

  lines.push(`${c++}. POLICIES, CODE OF CONDUCT AND DISCIPLINARY PROCESS`);
  lines.push(`7.1 Workplace Governance: ${conductPolicies}.`);
  lines.push('');

  lines.push(`${c++}. NOTICE PERIOD, TERMINATION AND FINAL SETTLEMENT`);
  lines.push(
    `8.1 Termination & Settlement: ${terminationTerms}${noticeDays ? ` (Standard Notice Period: ${noticeDays} days written notice or salary in lieu thereof where permitted by law).` : '.'}`,
  );
  lines.push(
    '8.2 Post-Employment Restraints Notice: Any post-termination non-compete restriction in India is subject to Section 27 of the Indian Contract Act, 1872 and must be reviewed by specialist employment counsel.',
  );
  lines.push('');

  lines.push(`${c++}. INDEMNITY AND REMEDIES`);
  lines.push(
    '9.1 Each Party shall remain liable for wilful misconduct, fraud, or breach of confidentiality/IP obligations in accordance with applicable law. Any recovery from wages is strictly subject to the Payment of Wages / Code on Wages limits.',
  );
  lines.push('');

  lines.push(...buildNoticesClause(ctx, c++));
  lines.push(...buildGoverningLawAndDisputeClause(ctx, c++));
  lines.push(...buildAnnexuresBlock(ctx, c++, ctx.schema.supportingDocuments));
  lines.push(...buildExecutionAndWitnessBlocks(ctx));
  return lines.join('\n');
}
