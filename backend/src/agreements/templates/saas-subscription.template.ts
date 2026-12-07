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

export function renderSaasSubscriptionTemplate(ctx: StructuredTemplateContext): string {
  const d = ctx.data;
  const serviceScope = pickField(
    d,
    ['saas_service_scope', 'info_service_description_subscription_term_and_users'],
    'Hosted Software Description, Subscription Term & Authorised User Scope',
  );
  const planFees = pickField(
    d,
    ['saas_fees_terms', 'info_plans_fees_taxes_renewal_and_payment'],
    'Subscription Plan, Fees, Taxes (GST), Billing Cycle & Renewal Terms',
  );
  const billingCycle = pickOptionalField(d, ['saas_billing_cycle']);
  const usageLimits = pickOptionalField(d, ['saas_usage_limits']);
  const autoRenewal = d.saas_auto_renewal === true;
  const slaPercent = pickOptionalField(d, ['saas_sla_uptime_percent']);
  const supportTier = pickOptionalField(d, ['saas_support_tier']);
  const permittedUse = pickField(
    d,
    ['saas_permitted_use', 'info_permitted_use_and_account_security'],
    'Permitted Use, Acceptable Use Policy & Account Credential Security',
  );
  const slaSupport = pickField(
    d,
    ['saas_sla_summary', 'info_availability_support_and_sla_reference'],
    'Service Availability, Support Channels & SLA Reference',
  );
  const customerData = pickField(
    d,
    ['saas_customer_data', 'info_customer_data_processing_and_export'],
    'Customer Data Ownership, Processing & Post-Termination Export',
  );
  const dataExportDays = pickOptionalField(d, ['saas_data_export_days']) || '30';
  const privacySecurity = pickField(
    d,
    ['saas_privacy_security', 'info_privacy_security_and_subprocessors'],
    'Information Security Controls, Privacy & Subprocessor Disclosure',
  );
  const ipRestrictions = pickField(
    d,
    ['saas_ip_restrictions', 'info_ip_restrictions_and_feedback'],
    'Provider IP Ownership, Licence Restrictions & Feedback',
  );
  const termDeletion = pickField(
    d,
    ['saas_suspension_termination', 'info_suspension_termination_and_data_deletion'],
    'Suspension, Termination & Data Deletion Schedule',
  );
  const liabilityIndemnity = pickField(
    d,
    ['saas_liability_indemnity', 'info_liability_indemnity_and_dispute_terms'],
    'Limitation of Liability, Indemnity & Exclusions',
  );

  const lines: string[] = [...buildDocumentHeader(ctx)];

  lines.push('RECITALS');
  lines.push(
    'WHEREAS, the SaaS Provider operates and hosts a cloud-based software platform and related services ("Services"), and the Customer desires to subscribe to and access the Services for its internal business operations on the terms of this Agreement;',
  );
  lines.push('NOW, THEREFORE, the Parties agree as follows:');
  lines.push('');

  let c = 1;
  lines.push(...buildPartiesIdentificationBlock(ctx, c++));

  lines.push(`${c++}. DEFINITIONS AND SUBSCRIPTION SCOPE`);
  lines.push(`2.1 Hosted Service & Authorised Users: ${serviceScope}.`);
  if (usageLimits) {
    lines.push(`2.2 Usage Limits & Entitlements: ${usageLimits}.`);
  }
  lines.push(
    '2.3 Subject to timely payment of Subscription Fees and compliance with this Agreement, the Provider grants the Customer a non-exclusive, non-transferable, non-sublicensable right to access and use the Services during the Subscription Term.',
  );
  lines.push('');

  lines.push(`${c++}. PERMITTED USE, RESTRICTIONS AND ACCOUNT SECURITY`);
  lines.push(`3.1 Acceptable Use & Security: ${permittedUse}.`);
  lines.push(`3.2 IP Ownership & Restrictions: ${ipRestrictions}.`);
  lines.push('');

  lines.push(`${c++}. SUBSCRIPTION FEES, TAXES, BILLING AND RENEWAL`);
  lines.push(
    `4.1 Commercial Fees & Taxes: ${planFees}${billingCycle ? ` (Billing Cycle: ${billingCycle})` : ''}. All fees are exclusive of applicable GST or indirect taxes unless expressly stated otherwise.`,
  );
  if (autoRenewal) {
    lines.push(
      '4.2 Auto-Renewal: Unless either Party gives written notice of non-renewal at least 30 days before the end of the then-current Subscription Term, the subscription shall automatically renew for successive periods at the agreed renewal rate.',
    );
  } else {
    lines.push(
      '4.2 Renewal: Renewal after expiry of the current Subscription Term requires mutual written confirmation or an executed renewal Order Form.',
    );
  }
  lines.push('');

  lines.push(`${c++}. SERVICE AVAILABILITY, SUPPORT AND SLA`);
  lines.push(
    `5.1 Availability & Support: ${slaSupport}${slaPercent ? ` (Target Uptime Commitment: ${slaPercent}%)` : ''}${supportTier ? ` | Support Tier: ${supportTier}` : ''}.`,
  );
  lines.push('');

  lines.push(`${c++}. CUSTOMER DATA, PRIVACY, SECURITY AND SUBPROCESSORS`);
  lines.push(`6.1 Customer Data & Export: ${customerData}.`);
  lines.push(`6.2 Privacy, Security & Subprocessors: ${privacySecurity}.`);
  lines.push(
    '6.3 Confidentiality: Each Party shall protect the other Party’s non-public commercial, technical, and customer information with reasonable care and use it solely to perform or receive the Services.',
  );
  lines.push('');

  lines.push(`${c++}. SUSPENSION, TERMINATION AND DATA DELETION`);
  lines.push(
    `7.1 Suspension & Termination: ${termDeletion}. Upon termination or expiry, the Provider shall make Customer Data available for export for ${dataExportDays} days, following which Customer Data shall be securely deleted or anonymised unless retention is required by law.`,
  );
  lines.push('');

  lines.push(`${c++}. WARRANTIES, INDEMNITY AND LIMITATION OF LIABILITY`);
  lines.push(`8.1 Liability & Indemnity Allocation: ${liabilityIndemnity}.`);
  lines.push('');

  lines.push(...buildNoticesClause(ctx, c++));
  lines.push(...buildGoverningLawAndDisputeClause(ctx, c++));
  lines.push(...buildAnnexuresBlock(ctx, c++, ctx.schema.supportingDocuments));
  lines.push(...buildExecutionAndWitnessBlocks(ctx));
  return lines.join('\n');
}
