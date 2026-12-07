import { AgreementTypeDefinition } from '../handbook-catalog';

export interface TemplateAttachmentItem {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  checklistLabel?: string;
  uploadedAt: string;
}

export interface StructuredTemplateContext {
  schema: AgreementTypeDefinition;
  title: string;
  categoryLabel: string;
  jurisdiction: string;
  stateName: string;
  effectiveDate: string;
  referenceNumber: string;
  language: string;
  data: Record<string, any>;
  parties: any[];
  attachments: TemplateAttachmentItem[];
}

export type StructuredTemplateRenderer = (ctx: StructuredTemplateContext) => string;

/**
 * Returns a trimmed string value if present, or an explicit incomplete placeholder.
 * Never invents missing dates, amounts, names, or commercial terms.
 */
export function valOrPlaceholder(
  value: unknown,
  placeholderLabel: string,
): string {
  if (value === undefined || value === null) {
    return `[TO BE COMPLETED: ${placeholderLabel}]`;
  }
  const str = String(value).trim();
  return str.length > 0 ? str : `[TO BE COMPLETED: ${placeholderLabel}]`;
}

/**
 * Picks the first non-empty field value across a list of candidate keys,
 * falling back to an explicit placeholder.
 */
export function pickField(
  data: Record<string, any>,
  keys: string[],
  placeholderLabel: string,
): string {
  for (const key of keys) {
    const v = data?.[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      return String(v).trim();
    }
  }
  return `[TO BE COMPLETED: ${placeholderLabel}]`;
}

export function pickOptionalField(
  data: Record<string, any>,
  keys: string[],
): string | null {
  for (const key of keys) {
    const v = data?.[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      return String(v).trim();
    }
  }
  return null;
}

export function buildDocumentHeader(ctx: StructuredTemplateContext): string[] {
  const lines: string[] = [];
  lines.push(ctx.title.toUpperCase());
  lines.push(
    `Category: ${ctx.categoryLabel} | Document Type: ${ctx.schema.name} (Template v${ctx.schema.templateVersion})`,
  );
  if (ctx.referenceNumber) {
    lines.push(`Reference Number: ${ctx.referenceNumber}`);
  }
  lines.push(
    `Effective Date: ${ctx.effectiveDate} | Language: ${ctx.language} | Governing Jurisdiction: ${ctx.jurisdiction}${ctx.stateName ? `, ${ctx.stateName}` : ''}`,
  );
  lines.push('');

  lines.push('IMPORTANT DRAFTING & LEGAL REVIEW NOTICE:');
  lines.push(
    `This document is a structured draft prepared via the GSIGN Dynamic Agreement Builder for review and completion by the parties. ${ctx.schema.draftingNote}`,
  );
  if (ctx.jurisdiction.toLowerCase().includes('india')) {
    lines.push(
      `JURISDICTION-SPECIFIC REVIEW NOTICE (${ctx.stateName || 'India'}): Verify applicable Indian central and ${ctx.stateName || 'state'} statutes, stamp duty under the Indian Stamp Act / state stamp legislation, and execution/registration formalities. GSIGN does not represent that this draft is legally approved, universally enforceable, or automatically compliant with every statutory or regulatory requirement without specialist legal review.`,
    );
  } else {
    lines.push(
      'CROSS-BORDER / INTERNATIONAL REVIEW NOTICE: Cross-border enforceability, mandatory local employment/privacy/corporate laws, tax withholding, and conflict-of-laws rules must be reviewed by qualified counsel in each relevant jurisdiction before execution.',
    );
  }
  if (ctx.schema.eSignEligibility === 'conditional_review') {
    lines.push(
      `EXECUTION NOTE: ${ctx.schema.stampDutyNote} ${ctx.schema.registrationNote}`,
    );
  }
  lines.push('');
  return lines;
}

export function buildPartiesIdentificationBlock(
  ctx: StructuredTemplateContext,
  clauseNumber: number,
  introSentence?: string,
): string[] {
  const lines: string[] = [];
  lines.push(`${clauseNumber}. PARTIES AND LEGAL CAPACITIES`);
  lines.push(
    introSentence ||
      `This ${ctx.title} ("Agreement") is made and entered into as of ${ctx.effectiveDate} ("Effective Date") by and between:`,
  );

  if (ctx.parties.length === 0) {
    lines.push(
      '(1) [TO BE COMPLETED: First Party Legal Name, Capacity, Registration/PAN if applicable, Registered Address, and Email].',
    );
    lines.push(
      '(2) [TO BE COMPLETED: Second Party Legal Name, Capacity, Registration/PAN if applicable, Registered Address, and Email].',
    );
    lines.push('');
    return lines;
  }

  ctx.parties.forEach((p, idx) => {
    const entity = p.entity_type || 'Individual';
    const isOrg = ['Company', 'LLP', 'Partnership', 'Trust / Society'].includes(entity);
    const cinPart = isOrg
      ? p.company_cin
        ? ` (CIN/Registration No.: ${p.company_cin})`
        : ' (CIN/Registration No.: [TO BE COMPLETED])'
      : '';
    const taxPart = p.id_tax_number ? ` (Tax/ID Ref: ${p.id_tax_number})` : '';
    const repPart = isOrg
      ? p.authorised_rep_name
        ? `, acting through its authorised representative ${p.authorised_rep_name} pursuant to ${p.authority_source || 'authorisation'}`
        : ', acting through its duly authorised representative ([TO BE COMPLETED: Representative Name & Authority])'
      : '';
    lines.push(
      `(${idx + 1}) ${valOrPlaceholder(p.legal_name, `Party ${idx + 1} Full Legal Name`)} [referred to as "${p.role || `Party ${idx + 1}`}"], a(n) ${entity}${cinPart}${taxPart}${repPart}, having its principal/registered/residential address at ${valOrPlaceholder(p.address, `Party ${idx + 1} Address`)} (Email: ${valOrPlaceholder(p.email, `Party ${idx + 1} Email`)}${p.phone ? `, Phone: ${p.phone}` : ''}).`,
    );
  });
  lines.push('');
  return lines;
}

export function buildNoticesClause(
  ctx: StructuredTemplateContext,
  clauseNumber: number,
): string[] {
  const lines: string[] = [];
  lines.push(`${clauseNumber}. NOTICES`);
  lines.push(
    'All formal notices, consents, and communications under this Agreement shall be in writing and delivered personally, by speed post/courier with acknowledgement, or via email to the respective addresses and email IDs recorded in Clause 1 (or such updated address notified in writing with at least 7 days prior notice). Notices sent by email shall be deemed received on the next business day unless a bounce/delivery-failure notice is received.',
  );
  if (ctx.parties.length > 0) {
    ctx.parties.forEach((p, idx) => {
      lines.push(
        `  - ${p.role || `Party ${idx + 1}`}: ${valOrPlaceholder(p.legal_name, 'Name')} | ${valOrPlaceholder(p.address, 'Address')} | Email: ${valOrPlaceholder(p.email, 'Email')}`,
      );
    });
  }
  lines.push('');
  return lines;
}

export function buildGoverningLawAndDisputeClause(
  ctx: StructuredTemplateContext,
  clauseNumber: number,
): string[] {
  const lines: string[] = [];
  const city = valOrPlaceholder(ctx.data.dispute_city, 'Seat / Jurisdiction City');
  const mechanism =
    ctx.data.dispute_resolution || 'Courts of competent jurisdiction';

  lines.push(`${clauseNumber}. GOVERNING LAW AND DISPUTE RESOLUTION`);
  lines.push(
    `This Agreement shall be governed by and construed in accordance with the laws of ${ctx.jurisdiction}${ctx.stateName ? ` (with applicable laws of ${ctx.stateName})` : ''}, without regard to conflict-of-law principles.`,
  );
  if (String(mechanism).toLowerCase().includes('arbitration')) {
    lines.push(
      `Dispute Resolution: Any dispute arising out of or in connection with this Agreement shall be resolved via ${mechanism}. The seat and venue of arbitration/proceedings shall be ${city}, conducted in ${ctx.language} before a sole arbitrator (or arbitral tribunal) mutually appointed in accordance with applicable arbitration law, subject to interim court relief at ${city}.`,
    );
  } else {
    lines.push(
      `Exclusive Jurisdiction: Subject to applicable mandatory statutory forums, the competent courts at ${city} shall have exclusive jurisdiction over any dispute arising out of or in connection with this Agreement.`,
    );
  }
  lines.push('');
  return lines;
}

export function buildAnnexuresBlock(
  ctx: StructuredTemplateContext,
  clauseNumber: number,
  expectedChecklist: string[],
): string[] {
  const lines: string[] = [];
  lines.push(`${clauseNumber}. SCHEDULES AND SUPPORTING ANNEXURES`);
  if (ctx.attachments.length > 0) {
    lines.push('Attached Supporting Documents:');
    ctx.attachments.forEach((att, idx) => {
      lines.push(
        `  Annexure ${idx + 1}: ${att.fileName}${att.checklistLabel ? ` (${att.checklistLabel})` : ''} [SHA-256: ${att.sha256.slice(0, 12)}...]`,
      );
    });
  } else {
    lines.push('Attached Supporting Documents: None attached in current draft.');
  }
  if (expectedChecklist.length > 0) {
    lines.push(
      `Reference Checklist Items for Execution Pack: ${expectedChecklist.join('; ')}.`,
    );
  }
  lines.push('');
  return lines;
}

export function buildExecutionAndWitnessBlocks(
  ctx: StructuredTemplateContext,
  executionStatement?: string,
): string[] {
  const lines: string[] = [];
  lines.push(
    executionStatement ||
      'IN WITNESS WHEREOF, the Parties have executed this Agreement through their duly authorised signatories as of the Effective Date.',
  );
  lines.push('');
  const list =
    ctx.parties.length > 0
      ? ctx.parties
      : [
          { role: ctx.schema.sections.find((s) => s.id === 'parties')?.fields?.[0]?.defaultValue?.[0]?.role || 'First Party', legal_name: '' },
          { role: ctx.schema.sections.find((s) => s.id === 'parties')?.fields?.[0]?.defaultValue?.[1]?.role || 'Second Party', legal_name: '' },
        ];

  list.forEach((p, idx) => {
    lines.push(
      `Party ${idx + 1} (${p.role || 'Signatory'}): ${p.legal_name || '[TO BE COMPLETED]'}   Authorised Signature: ______________________   Date: __________`,
    );
  });

  if (ctx.data.witness_required) {
    const witnesses = Array.isArray(ctx.data.witnesses) ? ctx.data.witnesses : [];
    lines.push('');
    lines.push('WITNESSES:');
    if (witnesses.length === 0) {
      lines.push(
        'Witness 1: [TO BE COMPLETED: Witness Name & Address]   Signature: ______________________',
      );
      lines.push(
        'Witness 2: [TO BE COMPLETED: Witness Name & Address]   Signature: ______________________',
      );
    } else {
      witnesses.forEach((w: any, idx: number) => {
        lines.push(
          `Witness ${idx + 1}: ${valOrPlaceholder(w.witness_name, 'Witness Name')} (${w.witness_address || w.witness_contact || '[TO BE COMPLETED: Witness Address/Contact]'})   Signature: ______________________`,
        );
      });
    }
  }
  return lines;
}
