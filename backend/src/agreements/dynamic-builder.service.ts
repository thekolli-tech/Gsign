import { BadRequestException, forwardRef, Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../database/database.service';
import { AgreementsService } from './agreements.service';
import type { SigningService } from '../signing/signing.service';
import {
  AGREEMENT_CATEGORIES,
  AgreementTypeDefinition,
  DynamicFieldSchema,
  getAgreementCatalogSummary,
  getAgreementTypeSchema,
  VisibilityCondition,
} from './handbook-catalog';
import { renderStructuredAgreementDraft } from './templates';

export interface BuilderAttachmentItem {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  checklistLabel?: string;
  uploadedAt: string;
}

export interface GenerateDraftPayload {
  typeSlug: string;
  formData: Record<string, any>;
  supportingAttachments?: BuilderAttachmentItem[];
}

export interface SaveBuilderDraftPayload {
  draftId?: string;
  categorySlug: string;
  typeSlug: string;
  isCustom?: boolean;
  customTitle?: string;
  templateVersion?: string;
  jurisdiction?: string;
  stateName?: string;
  language?: string;
  legalReviewAcknowledged?: boolean;
  formData: Record<string, any>;
  supportingAttachments?: BuilderAttachmentItem[];
  generatedContent?: string;
}

export function isFieldVisible(
  condition: VisibilityCondition | undefined,
  scopeValues: Record<string, any>,
): boolean {
  if (!condition) return true;
  const actual = scopeValues?.[condition.fieldKey];
  switch (condition.operator) {
    case 'truthy':
      return Boolean(actual);
    case 'equals':
      return actual === condition.value;
    case 'not_equals':
      return actual !== condition.value;
    case 'in':
      return Array.isArray(condition.value) && condition.value.includes(actual);
    default:
      return true;
  }
}

@Injectable()
export class DynamicBuilderService {
  private readonly logger = new Logger(DynamicBuilderService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly agreementsService: AgreementsService,
    @Optional() @Inject(forwardRef(() => require('../signing/signing.service').SigningService))
    private readonly signingService?: SigningService,
  ) {}

  getCatalog() {
    return getAgreementCatalogSummary();
  }

  getTypeSchema(typeSlug: string): AgreementTypeDefinition {
    const schema = getAgreementTypeSchema(typeSlug);
    if (!schema) {
      throw new NotFoundException(`Agreement type "${typeSlug}" was not found.`);
    }
    return schema;
  }

  validateFormData(schema: AgreementTypeDefinition, formData: Record<string, any>): string[] {
    const errors: string[] = [];
    const data = formData && typeof formData === 'object' ? formData : {};

    for (const section of schema.sections) {
      for (const field of section.fields) {
        if (!isFieldVisible(field.visibleWhen, data)) continue;
        const val = data[field.key];

        if (field.type === 'party_block' || field.type === 'property_block' || field.type === 'repeatable' || field.type === 'signature_witness') {
          const items = Array.isArray(val) ? val : [];
          if (field.required && items.length < (field.minItems || 1)) {
            errors.push(`${field.label} requires at least ${field.minItems || 1} entry.`);
            continue;
          }
          if (field.itemFields) {
            items.forEach((item, idx) => {
              for (const subField of field.itemFields!) {
                if (!isFieldVisible(subField.visibleWhen, item || {})) continue;
                if (subField.required) {
                  const subVal = item?.[subField.key];
                  if (subVal === undefined || subVal === null || String(subVal).trim() === '') {
                    errors.push(`${field.label} #${idx + 1}: ${subField.label} is required.`);
                  }
                }
              }
            });
          }
        } else if (field.required) {
          if (field.type === 'checkbox') {
            if (val !== true) errors.push(`${field.label} must be confirmed.`);
          } else if (val === undefined || val === null || String(val).trim() === '') {
            errors.push(`${field.label} is required.`);
          }
        }
      }
    }

    return errors;
  }

  generateDraft(payload: GenerateDraftPayload) {
    const schema = this.getTypeSchema(payload.typeSlug);
    const data = payload.formData && typeof payload.formData === 'object' ? payload.formData : {};
    const validationErrors = this.validateFormData(schema, data);
    if (validationErrors.length > 0) {
      throw new BadRequestException({
        message: validationErrors[0],
        validationErrors,
      });
    }

    const title = String(data.document_title || schema.name).trim();
    const categoryMeta = AGREEMENT_CATEGORIES.find((c) => c.slug === schema.categorySlug);
    const categoryLabel =
      schema.isCustom && data.custom_category_label
        ? String(data.custom_category_label).trim()
        : categoryMeta?.name || schema.categorySlug;
    const jurisdiction = String(data.jurisdiction || 'India').trim();
    const stateName = String(data.state_name || '').trim();
    const effectiveDate = String(data.effective_date || new Date().toISOString().slice(0, 10)).trim();
    const refNo = String(data.reference_number || '').trim();
    const language = String(data.language || 'English').trim();
    const parties: any[] = Array.isArray(data.parties) ? data.parties : [];
    const attachments = Array.isArray(payload.supportingAttachments) ? payload.supportingAttachments : [];

    // Use dedicated structured template if available for this high-priority type
    const structuredContent = renderStructuredAgreementDraft({
      schema,
      title,
      categoryLabel,
      jurisdiction,
      stateName,
      effectiveDate,
      referenceNumber: refNo,
      language,
      data,
      parties,
      attachments,
    });
    if (structuredContent) {
      return {
        title,
        categorySlug: schema.categorySlug,
        typeSlug: schema.slug,
        templateVersion: schema.templateVersion,
        department: schema.department,
        requiresLegalReview: schema.requiresLegalReview,
        eSignEligibility: schema.eSignEligibility,
        draftingNote: schema.draftingNote,
        stampDutyNote: schema.stampDutyNote,
        registrationNote: schema.registrationNote,
        generatedContent: structuredContent,
      };
    }

    const lines: string[] = [];
    lines.push(title.toUpperCase());
    lines.push(`Category: ${categoryLabel} | Document Type: ${schema.name} (Template v${schema.templateVersion})`);
    if (refNo) lines.push(`Reference Number: ${refNo}`);
    lines.push(`Effective Date: ${effectiveDate} | Governing Jurisdiction: ${jurisdiction}${stateName ? `, ${stateName}` : ''}`);
    lines.push('');

    // Legal Safeguard Header
    lines.push('IMPORTANT DRAFTING & LEGAL REVIEW NOTICE:');
    lines.push(
      `This document was generated as a structured draft from the GSIGN Dynamic Agreement Builder. ${schema.draftingNote}`,
    );
    if (schema.eSignEligibility === 'excluded_by_it_act') {
      lines.push(
        'WARNING (IT ACT, 2000 FIRST SCHEDULE): This instrument category may be excluded from electronic execution under Indian law. Verify physical execution, stamp duty, witness attestation, and Sub-Registrar registration before relying on this document.',
      );
    } else if (schema.eSignEligibility === 'conditional_review') {
      lines.push(
        `EXECUTION NOTE: ${schema.stampDutyNote} ${schema.registrationNote}`,
      );
    }
    lines.push('');

    // 1. Parties
    if (parties.length > 0) {
      lines.push('1. PARTIES AND LEGAL CAPACITIES');
      lines.push(`This ${title} ("Agreement") is entered into on ${effectiveDate} by and between:`);
      parties.forEach((p, idx) => {
        const entity = p.entity_type || 'Individual';
        const cinPart =
          ['Company', 'LLP', 'Partnership', 'Trust / Society'].includes(entity) && p.company_cin
            ? ` (Registration/CIN: ${p.company_cin})`
            : '';
        const repPart =
          ['Company', 'LLP', 'Partnership', 'Trust / Society'].includes(entity) && p.authorised_rep_name
            ? `, acting through its authorised representative ${p.authorised_rep_name} pursuant to ${p.authority_source || 'authorisation'}`
            : '';
        lines.push(
          `(${idx + 1}) ${p.legal_name || 'Unnamed Party'} [${p.role || `Party ${idx + 1}`}], a(n) ${entity}${cinPart}${repPart}, residing/registered at ${p.address || 'Address not specified'} (Email: ${p.email || 'N/A'}${p.phone ? `, Phone: ${p.phone}` : ''}).`,
        );
      });
      lines.push('');
    }

    // 2. Purpose & Custom/Specific Clauses
    let clauseNum = 2;
    lines.push(`${clauseNum++}. PURPOSE AND SUBJECT MATTER`);
    lines.push(String(data.custom_purpose || schema.purpose));
    lines.push('');

    // Property schedules
    if (Array.isArray(data.properties) && data.properties.length > 0) {
      lines.push(`${clauseNum++}. SCHEDULE OF PROPERTY / PREMISES`);
      data.properties.forEach((prop: any, idx: number) => {
        const parts = [
          `Property #${idx + 1}: ${prop.property_address || 'Address specified in schedule'}`,
          prop.unit_number ? `Unit/No: ${prop.unit_number}` : '',
          prop.survey_khata_no ? `Survey/Khata/PID: ${prop.survey_khata_no}` : '',
          prop.area_sqft ? `Area: ${prop.area_sqft}` : '',
          prop.permitted_use ? `Permitted Use: ${prop.permitted_use}` : '',
          prop.boundaries ? `Boundaries: ${prop.boundaries}` : '',
          prop.inventory_summary ? `Inventory/Fixtures: ${prop.inventory_summary}` : '',
        ].filter(Boolean);
        lines.push(parts.join(' | '));
      });
      lines.push('');
    }

    // Rental / Financial Conditional Terms
    if (data.monthly_rent !== undefined && data.monthly_rent !== '') {
      lines.push(`${clauseNum++}. RENT, DEPOSIT AND COMMERCIAL TERMS`);
      lines.push(`Monthly Rent / Fee: INR ${data.monthly_rent}, payable on or before day ${data.rent_due_date || 5} of each month.`);
      if (data.has_security_deposit && data.security_deposit_amount) {
        lines.push(
          `Security Deposit: INR ${data.security_deposit_amount}, refundable within ${data.deposit_refund_days || 30} days of vacant handover subject to permitted deductions (${data.deposit_deduction_rules || 'unpaid dues and verified damages'}).`,
        );
      }
      if (data.rent_escalation_applicable && data.rent_escalation_percent) {
        lines.push(`Rent Escalation: ${data.rent_escalation_percent}% escalation as mutually scheduled.`);
      }
      if (data.lock_in_applicable && data.lock_in_months) {
        lines.push(`Lock-in Period: ${data.lock_in_months} months from commencement.`);
      }
      if (data.notice_period_days) {
        lines.push(`Notice Period: ${data.notice_period_days} days prior written notice.`);
      }
      lines.push('');
    }

    // Loan Conditional Terms
    if (data.principal_amount !== undefined && data.principal_amount !== '') {
      lines.push(`${clauseNum++}. LOAN PRINCIPAL, INTEREST AND REPAYMENT`);
      lines.push(`Principal Amount: INR ${data.principal_amount} (Disbursement Date: ${data.disbursement_date || effectiveDate}).`);
      if (data.interest_bearing) {
        lines.push(
          `Interest: ${data.interest_rate_percent || 0}% per annum calculated on a ${data.interest_calculation_method || 'Simple Interest'} basis.`,
        );
      } else {
        lines.push('Interest: This loan is interest-free unless otherwise specified upon default in accordance with applicable law.');
      }
      if (Array.isArray(data.repayment_milestones) && data.repayment_milestones.length > 0) {
        lines.push('Repayment Schedule:');
        data.repayment_milestones.forEach((m: any, idx: number) => {
          lines.push(`  - ${m.instalment_label || `Instalment ${idx + 1}`}: INR ${m.amount || 0} due on ${m.due_date || 'TBD'}`);
        });
      }
      if (data.guarantor_required && data.guarantor_name) {
        lines.push(
          `Guarantor / Surety: ${data.guarantor_name} (${data.guarantor_address || 'Address on record'})${data.guarantor_liability_cap ? `, capped at INR ${data.guarantor_liability_cap}` : ''}.`,
        );
      }
      lines.push('');
    }

    // Commercial Milestones
    if (Array.isArray(data.payment_milestones) && data.payment_milestones.length > 0) {
      lines.push(`${clauseNum++}. COMMERCIAL CONSIDERATION AND PAYMENT MILESTONES`);
      if (data.total_contract_value) {
        lines.push(`Total Contract Value: INR ${data.total_contract_value} (${data.taxes_treatment || 'Exclusive of GST'}).`);
      }
      data.payment_milestones.forEach((m: any, idx: number) => {
        lines.push(
          `  ${idx + 1}. ${m.milestone_name || m.stage || `Milestone ${idx + 1}`}: INR ${m.amount || 0}${m.due_date ? ` (Due: ${m.due_date})` : ''}${m.deliverable ? ` — ${m.deliverable}` : ''}`,
        );
      });
      lines.push('');
    }

    // Custom Clauses
    if (Array.isArray(data.custom_clauses) && data.custom_clauses.length > 0) {
      data.custom_clauses.forEach((cl: any) => {
        if (cl?.clause_title || cl?.clause_body) {
          lines.push(`${clauseNum++}. ${String(cl.clause_title || 'CUSTOM CLAUSE').toUpperCase()}`);
          lines.push(String(cl.clause_body || ''));
          lines.push('');
        }
      });
      if (data.has_commercial_consideration && data.total_contract_value) {
        lines.push(`${clauseNum++}. COMMERCIAL TERMS`);
        lines.push(`Total Consideration: INR ${data.total_contract_value}. ${data.payment_terms_summary || ''}`);
        lines.push('');
      }
      if (data.term_duration || data.termination_notice) {
        lines.push(`${clauseNum++}. TERM AND TERMINATION`);
        if (data.term_duration) lines.push(`Duration: ${data.term_duration}`);
        if (data.termination_notice) lines.push(String(data.termination_notice));
        lines.push('');
      }
    }

    // Handbook specific fields
    const infoSection = schema.sections.find((s) => s.id === 'handbook_terms');
    if (infoSection) {
      const populatedInfo = infoSection.fields.filter(
        (f) => data[f.key] !== undefined && data[f.key] !== null && String(data[f.key]).trim() !== '',
      );
      if (populatedInfo.length > 0) {
        lines.push(`${clauseNum++}. SPECIFIC TERMS, OBLIGATIONS AND COVENANTS`);
        populatedInfo.forEach((f) => {
          lines.push(`- ${f.label}: ${String(data[f.key]).trim()}`);
        });
        lines.push('');
      }
    }

    // Supporting Documents
    if (attachments.length > 0) {
      lines.push(`${clauseNum++}. SUPPORTING DOCUMENTS & ANNEXURES`);
      attachments.forEach((att, idx) => {
        lines.push(
          `  Annexure ${idx + 1}: ${att.fileName}${att.checklistLabel ? ` (${att.checklistLabel})` : ''} [SHA-256: ${att.sha256.slice(0, 12)}...]`,
        );
      });
      lines.push('');
    }

    // Dispute Resolution & Governing Law
    lines.push(`${clauseNum++}. GOVERNING LAW AND DISPUTE RESOLUTION`);
    lines.push(
      `This Agreement shall be governed by the laws of ${jurisdiction}${stateName ? ` (applicable laws of ${stateName})` : ''}. Disputes shall be resolved via ${data.dispute_resolution || 'Courts of competent jurisdiction'} seated at ${data.dispute_city || 'Bengaluru'}.`,
    );
    lines.push('');

    // Execution & Witness Blocks
    lines.push('IN WITNESS WHEREOF, the parties have executed this Agreement as of the Effective Date.');
    lines.push('');
    parties.forEach((p, idx) => {
      lines.push(`Party ${idx + 1} (${p.role || 'Signatory'}): ${p.legal_name || '__________________'}   Signature: ______________________   Date: __________`);
    });

    if (data.witness_required && Array.isArray(data.witnesses) && data.witnesses.length > 0) {
      lines.push('');
      lines.push('WITNESSES:');
      data.witnesses.forEach((w: any, idx: number) => {
        lines.push(
          `Witness ${idx + 1}: ${w.witness_name || '__________________'} (${w.witness_address || w.witness_contact || 'Address/Contact'})   Signature: ______________________`,
        );
      });
    }

    return {
      title,
      categorySlug: schema.categorySlug,
      typeSlug: schema.slug,
      templateVersion: schema.templateVersion,
      department: schema.department,
      requiresLegalReview: schema.requiresLegalReview,
      eSignEligibility: schema.eSignEligibility,
      draftingNote: schema.draftingNote,
      stampDutyNote: schema.stampDutyNote,
      registrationNote: schema.registrationNote,
      generatedContent: lines.join('\n'),
    };
  }

  processAttachment(file: any, checklistLabel?: string): BuilderAttachmentItem {
    if (!file || !file.buffer) {
      throw new BadRequestException('No attachment file received.');
    }
    const maxBytes = 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new BadRequestException('Attachment exceeds 10 MB size limit.');
    }
    const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
    return {
      id: crypto.randomUUID(),
      fileName: String(file.originalname || 'attachment').slice(0, 200),
      mimeType: String(file.mimetype || 'application/octet-stream'),
      sizeBytes: Number(file.size || file.buffer.length),
      sha256,
      checklistLabel: checklistLabel ? String(checklistLabel).slice(0, 160) : undefined,
      uploadedAt: new Date().toISOString(),
    };
  }

  async listDrafts(tenantId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT id, category_slug, type_slug, is_custom, custom_title, template_version,
                jurisdiction, state_name, language, legal_review_acknowledged, status,
                agreement_id, created_at, updated_at
         FROM agreement_builder_drafts
         WHERE tenant_id = $1::uuid
         ORDER BY updated_at DESC
         LIMIT 50`,
        [tenantId],
      );
      return res.rows;
    });
  }

  async getDraft(tenantId: string, draftId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM agreement_builder_drafts WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [draftId, tenantId],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Builder draft not found.');
      }
      return res.rows[0];
    });
  }

  async saveDraft(tenantId: string, userId: string, payload: SaveBuilderDraftPayload) {
    const schema = this.getTypeSchema(payload.typeSlug);
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      if (payload.draftId) {
        const upd = await client.query(
          `UPDATE agreement_builder_drafts
           SET category_slug = $1,
               type_slug = $2,
               is_custom = $3,
               custom_title = $4,
               template_version = $5,
               jurisdiction = $6,
               state_name = $7,
               language = $8,
               legal_review_acknowledged = $9,
               form_data = $10::jsonb,
               supporting_attachments = $11::jsonb,
               generated_content = $12,
               updated_at = NOW()
           WHERE id = $13::uuid AND tenant_id = $14::uuid
           RETURNING *`,
          [
            payload.categorySlug || schema.categorySlug,
            schema.slug,
            Boolean(payload.isCustom || schema.isCustom),
            payload.customTitle || null,
            payload.templateVersion || schema.templateVersion,
            payload.jurisdiction || 'India',
            payload.stateName || '',
            payload.language || 'en',
            Boolean(payload.legalReviewAcknowledged),
            JSON.stringify(payload.formData || {}),
            JSON.stringify(payload.supportingAttachments || []),
            payload.generatedContent || null,
            payload.draftId,
            tenantId,
          ],
        );
        if (!upd.rows[0]) throw new NotFoundException('Builder draft not found.');
        return upd.rows[0];
      }

      const ins = await client.query(
        `INSERT INTO agreement_builder_drafts (
           tenant_id, created_by, category_slug, type_slug, is_custom, custom_title,
           template_version, jurisdiction, state_name, language,
           legal_review_acknowledged, form_data, supporting_attachments, generated_content, status
         )
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb, $14, 'Draft')
         RETURNING *`,
        [
          tenantId,
          userId || null,
          payload.categorySlug || schema.categorySlug,
          schema.slug,
          Boolean(payload.isCustom || schema.isCustom),
          payload.customTitle || null,
          payload.templateVersion || schema.templateVersion,
          payload.jurisdiction || 'India',
          payload.stateName || '',
          payload.language || 'en',
          Boolean(payload.legalReviewAcknowledged),
          JSON.stringify(payload.formData || {}),
          JSON.stringify(payload.supportingAttachments || []),
          payload.generatedContent || null,
        ],
      );
      return ins.rows[0];
    });
  }

  async finalizeToAgreement(
    tenantId: string,
    user: any,
    payload: {
      draftId?: string;
      typeSlug: string;
      formData: Record<string, any>;
      supportingAttachments?: BuilderAttachmentItem[];
      editedContent?: string;
      initialStatus?: 'Draft' | 'Awaiting signature' | 'Awaiting OTP';
    },
    ip?: string,
  ) {
    const generated = this.generateDraft({
      typeSlug: payload.typeSlug,
      formData: payload.formData,
      supportingAttachments: payload.supportingAttachments,
    });
    const schema = this.getTypeSchema(payload.typeSlug);

    if (schema.eSignEligibility === 'excluded_by_it_act' && payload.initialStatus && payload.initialStatus !== 'Draft') {
      throw new BadRequestException(
        `${schema.name} is flagged under the IT Act First Schedule exclusion. Save as Draft and verify physical/registered execution requirements before sending for e-signature.`,
      );
    }

    const parties: any[] = Array.isArray(payload.formData?.parties) ? payload.formData.parties : [];
    const primaryRecipient = parties[1] || parties[0] || {};
    const recipientName = String(primaryRecipient.legal_name || 'Counterparty').trim();
    const recipientEmail = String(primaryRecipient.email || user?.email || 'recipient@example.com').trim();
    const feeVal = Number(
      payload.formData?.monthly_rent ||
        payload.formData?.principal_amount ||
        payload.formData?.total_contract_value ||
        payload.formData?.sale_consideration ||
        0,
    );

    const created = await this.agreementsService.createAgreement(
      tenantId,
      user,
      {
        recipient_name: recipientName,
        recipient_email: recipientEmail,
        recipient_phone: primaryRecipient.phone || undefined,
        template_type: generated.title,
        department: schema.department,
        initial_status: payload.initialStatus || 'Draft',
        content: (payload.editedContent || generated.generatedContent).trim(),
        fee_amount: Number.isFinite(feeVal) ? feeVal : 0,
        period: String(payload.formData?.term_duration || '12 months'),
        sign_method: 'otp_verified',
        witness_required: Boolean(payload.formData?.witness_required),
        witness_name: Array.isArray(payload.formData?.witnesses)
          ? payload.formData.witnesses[0]?.witness_name
          : undefined,
        defer_signing_request: Boolean(payload.initialStatus && payload.initialStatus !== 'Draft'),
      } as any,
      ip,
    );

    const metadata = {
      categorySlug: schema.categorySlug,
      typeSlug: schema.slug,
      templateVersion: schema.templateVersion,
      isCustom: Boolean(schema.isCustom),
      jurisdiction: payload.formData?.jurisdiction || 'India',
      stateName: payload.formData?.state_name || '',
      eSignEligibility: schema.eSignEligibility,
      requiresLegalReview: schema.requiresLegalReview,
      supportingAttachments: payload.supportingAttachments || [],
      formData: payload.formData,
    };

    try {
      const agUuid = created?.uuid || created?.id;
      if (agUuid) {
        await this.db.executeWithTenantContext(tenantId, async (client) => {
          await client.query(
            `UPDATE agreements SET builder_metadata = $1::jsonb WHERE id = $2::uuid AND tenant_id = $3::uuid`,
            [JSON.stringify(metadata), agUuid, tenantId],
          );
          if (payload.draftId) {
            await client.query(
              `UPDATE agreement_builder_drafts SET agreement_id = $1::uuid, status = 'Finalized', updated_at = NOW()
               WHERE id = $2::uuid AND tenant_id = $3::uuid`,
              [agUuid, payload.draftId, tenantId],
            );
          }
        });
      }
    } catch {
      // Non-blocking if migration 025 not yet applied
    }

    let emailDelivery: any[] | undefined;
    let signingDispatchWarning: string | undefined;
    if (payload.initialStatus && payload.initialStatus !== 'Draft' && this.signingService && created?.uuid) {
      try {
        const signingRes = await this.signingService.createSigningRequest(
          tenantId,
          user,
          {
            agreement_id: created.uuid,
            sequential: true,
            recipients: [
              {
                name: recipientName,
                email: recipientEmail,
                signing_order: 1,
                is_required: true,
                sign_method: 'otp_verified',
                recipient_role: 'SIGNER',
              },
            ],
          },
          process.env.FRONTEND_URL || process.env.APP_URL || 'https://www.gsign.in',
          ip,
        );
        emailDelivery = signingRes?.email_delivery;
      } catch (err: any) {
        signingDispatchWarning = err?.message || 'Signing invitation dispatch failed.';
        this.logger?.warn?.(
          `Dynamic builder auto signing dispatch failed for ${created.id}: ${signingDispatchWarning}`,
        );
      }
    }

    return {
      ...created,
      ...(emailDelivery ? { email_delivery: emailDelivery } : {}),
      ...(signingDispatchWarning ? { signing_dispatch_warning: signingDispatchWarning } : {}),
    };
  }
}
