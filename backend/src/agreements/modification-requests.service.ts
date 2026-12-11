import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import * as path from 'path';
import { PoolClient } from 'pg';
import { DatabaseService } from '../database/database.service';
import { StorageService } from '../documents/storage.service';
import { EmailService } from '../notifications/email.service';

const MAX_MOD_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_MOD_ATTACHMENT_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.txt',
  '.csv',
  '.docx',
]);

export interface ModificationUploadedFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Injectable()
export class ModificationRequestsService {
  private readonly logger = new Logger(ModificationRequestsService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly storageService: StorageService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  private sha256(content: string): string {
    return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
  }

  private validateAttachment(file: ModificationUploadedFile): { safeName: string } {
    if (!file || !file.buffer || file.size <= 0) {
      throw new BadRequestException('Uploaded attachment is empty.');
    }
    if (file.size > MAX_MOD_ATTACHMENT_BYTES) {
      throw new BadRequestException('Attachment exceeds maximum allowed size of 10 MB.');
    }
    const rawName = path.basename(file.originalname || 'attachment');
    const ext = path.extname(rawName).toLowerCase();
    if (!ALLOWED_MOD_ATTACHMENT_EXTENSIONS.has(ext)) {
      throw new BadRequestException(
        `Unsupported attachment type (${ext || 'unknown'}). Allowed: PDF, PNG, JPG, WEBP, TXT, CSV, DOCX.`,
      );
    }
    const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180) || `file${ext}`;
    return { safeName };
  }

  private async ensureNoExistingSignatures(client: PoolClient, agreementId: string, agreementStatus: string) {
    if (['Completed', 'Cancelled', 'Expired', 'Rejected'].includes(agreementStatus)) {
      throw new ConflictException(`Modifications are not permitted when agreement status is ${agreementStatus}.`);
    }
    const signedRes = await client.query(
      `SELECT 1 FROM signing_recipients WHERE agreement_id = $1::uuid AND status = 'SIGNED' LIMIT 1`,
      [agreementId],
    );
    if (signedRes.rows.length > 0) {
      throw new ConflictException('Modifications are locked because one or more recipients have already signed.');
    }
  }

  private async notifyEmail(toEmail: string | null | undefined, agreementNumber: string, recipientName: string, subject: string, message: string) {
    if (!toEmail || !this.emailService) return;
    try {
      await this.emailService.sendNotification({
        to: toEmail,
        template: 'agreement_modification_update',
        payload: {
          agreementNumber,
          recipientName,
          subject,
          message,
        },
      });
    } catch (err: any) {
      this.logger.warn(`Modification notification email skipped/failed: ${err?.message || 'unknown'}`);
    }
  }

  async submitRecipientRequest(
    ctx: { tenantId: string; agreementId: string; signingRequestId: string; recipientId: string },
    input: {
      field_or_section: string;
      current_value?: string;
      requested_value: string;
      reason: string;
    },
    file?: ModificationUploadedFile,
    ip?: string,
  ) {
    const fieldOrSection = String(input.field_or_section || '').trim();
    const currentValue = String(input.current_value || '').trim();
    const requestedValue = String(input.requested_value || '').trim();
    const reason = String(input.reason || '').trim();

    if (fieldOrSection.length < 2 || fieldOrSection.length > 160) {
      throw new BadRequestException('Field or section name is required (2-160 characters).');
    }
    if (!requestedValue) {
      throw new BadRequestException('Requested value is required.');
    }
    if (reason.length < 3) {
      throw new BadRequestException('Please provide a reason for the requested modification.');
    }

    const res = await this.db.executeWithTenantContext(ctx.tenantId, async (client) => {
      const agrRes = await client.query(
        `SELECT a.*, u.email AS owner_email, u.full_name AS owner_name
         FROM agreements a
         LEFT JOIN users u ON u.id = a.created_by
         WHERE a.id = $1::uuid
         FOR UPDATE OF a`,
        [ctx.agreementId],
      );
      if (agrRes.rows.length === 0) {
        throw new NotFoundException('Agreement not found.');
      }
      const agreement = agrRes.rows[0];

      const recRes = await client.query(
        `SELECT * FROM signing_recipients WHERE id = $1::uuid FOR UPDATE`,
        [ctx.recipientId],
      );
      if (recRes.rows.length === 0) {
        throw new NotFoundException('Recipient record not found.');
      }
      const recipient = recRes.rows[0];
      if (recipient.status === 'SIGNED') {
        throw new ConflictException('You have already signed this agreement and cannot request pre-signing modifications.');
      }
      if (['VIEWER', 'CC'].includes(String(recipient.recipient_role || '').toUpperCase())) {
        throw new ForbiddenException('Viewer and CC recipients cannot request agreement modifications.');
      }

      await this.ensureNoExistingSignatures(client, ctx.agreementId, agreement.status);

      const dupRes = await client.query(
        `SELECT 1 FROM agreement_modification_requests
         WHERE agreement_id = $1::uuid
           AND recipient_id = $2::uuid
           AND LOWER(field_or_section) = LOWER($3)
           AND requested_value = $4
           AND status = 'pending'
         LIMIT 1`,
        [ctx.agreementId, ctx.recipientId, fieldOrSection, requestedValue],
      );
      if (dupRes.rows.length > 0) {
        throw new ConflictException('An identical pending modification request already exists.');
      }

      let attachmentName: string | null = null;
      let attachmentMime: string | null = null;
      let attachmentSize: number | null = null;
      let attachmentKey: string | null = null;

      if (file) {
        const { safeName } = this.validateAttachment(file);
        const key = `agreements/${ctx.tenantId}/${ctx.agreementId}/modifications/${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeName}`;
        const stored = await this.storageService.putPrivateObject(
          key,
          file.buffer,
          file.mimetype || 'application/octet-stream',
        );
        attachmentName = safeName;
        attachmentMime = file.mimetype || 'application/octet-stream';
        attachmentSize = file.size;
        attachmentKey = `${stored.provider}|${stored.bucket}|${stored.key}`;
      }

      const currentVersion = Number(agreement.current_version || 1);
      const insertRes = await client.query(
        `INSERT INTO agreement_modification_requests
         (tenant_id, agreement_id, signing_request_id, recipient_id, requester_email, requester_name,
          agreement_version_at_request, field_or_section, current_value, requested_value, reason,
          attachment_name, attachment_mime_type, attachment_byte_size, attachment_storage_key, status)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'pending')
         RETURNING *`,
        [
          ctx.tenantId,
          ctx.agreementId,
          ctx.signingRequestId,
          ctx.recipientId,
          recipient.email,
          recipient.name,
          currentVersion,
          fieldOrSection,
          currentValue,
          requestedValue,
          reason,
          attachmentName,
          attachmentMime,
          attachmentSize,
          attachmentKey,
        ],
      );

      await client.query(
        `INSERT INTO agreement_events (tenant_id, agreement_id, title, description, event_type, ip_address, document_hash)
         VALUES ($1::uuid, $2::uuid, $3, $4, 'modification_requested', $5, $6)`,
        [
          ctx.tenantId,
          ctx.agreementId,
          'Modification Requested by Recipient',
          `${recipient.name} (${recipient.email}) requested a correction to "${fieldOrSection}": "${requestedValue}". Reason: ${reason}`,
          ip || '0.0.0.0',
          agreement.document_hash,
        ],
      );

      await client.query(
        `INSERT INTO audit_logs (tenant_id, actor_id, actor_email, actor_role, action, target_type, target_id, reason, metadata)
         VALUES ($1::uuid, NULL, $2, 'Recipient', 'AGREEMENT_MODIFICATION_REQUESTED', 'agreement', $3::text, $4, $5::jsonb)`,
        [
          ctx.tenantId,
          recipient.email,
          ctx.agreementId,
          reason,
          JSON.stringify({ request_id: insertRes.rows[0].id, field_or_section: fieldOrSection, version: currentVersion }),
        ],
      );

      return { request: insertRes.rows[0], agreement };
    });

    await this.notifyEmail(
      res.agreement.owner_email,
      res.agreement.agreement_number,
      res.agreement.owner_name || 'Agreement Owner',
      `Modification Requested on ${res.agreement.agreement_number}`,
      `${res.request.requester_name} (${res.request.requester_email}) requested a correction to "${fieldOrSection}".\nRequested value: ${requestedValue}\nReason: ${reason}`,
    );

    return res.request;
  }

  async listTenantPendingRequests(tenantId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT r.*, a.agreement_number, a.template_type, a.status AS agreement_status, a.current_version
         FROM agreement_modification_requests r
         JOIN agreements a ON a.id = r.agreement_id
         WHERE r.tenant_id = $1::uuid
         ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.created_at DESC
         LIMIT 50`,
        [tenantId],
      );
      return res.rows;
    });
  }

  private async resolveAgreement(client: PoolClient, tenantId: string, identifier: string, forUpdate = false): Promise<any> {
    const clean = String(identifier || '').trim();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean);
    const lockClause = forUpdate ? 'FOR UPDATE' : 'LIMIT 1';
    const res = isUuid
      ? await client.query(
          `SELECT * FROM agreements WHERE id = $1::uuid AND tenant_id = $2::uuid ${lockClause}`,
          [clean, tenantId],
        )
      : await client.query(
          `SELECT * FROM agreements WHERE agreement_number = $1 AND tenant_id = $2::uuid ${lockClause}`,
          [clean, tenantId],
        );
    if (res.rows.length === 0) {
      throw new NotFoundException('Agreement not found.');
    }
    return res.rows[0];
  }

  async listForAgreement(tenantId: string, agreementId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const agreement = await this.resolveAgreement(client, tenantId, agreementId, false);
      const resolvedId = agreement.id;
      const [reqRes, verRes] = await Promise.all([
        client.query(
          `SELECT * FROM agreement_modification_requests WHERE agreement_id = $1::uuid ORDER BY created_at DESC`,
          [resolvedId],
        ),
        client.query(
          `SELECT * FROM agreement_versions WHERE agreement_id = $1::uuid ORDER BY version_number DESC`,
          [resolvedId],
        ),
      ]);
      return {
        current_version: Number(agreement.current_version || 1),
        modification_requests: reqRes.rows,
        versions: verRes.rows,
      };
    });
  }

  async listForRecipient(tenantId: string, agreementId: string, recipientId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const [reqRes, verRes] = await Promise.all([
        client.query(
          `SELECT id, field_or_section, current_value, requested_value, reason, status, owner_response,
                  reviewed_by_name, reviewed_at, applied_version, agreement_version_at_request,
                  attachment_name, attachment_byte_size, created_at, updated_at
           FROM agreement_modification_requests
           WHERE agreement_id = $1::uuid AND recipient_id = $2::uuid
           ORDER BY created_at DESC`,
          [agreementId, recipientId],
        ),
        client.query(
          `SELECT id, version_number, document_hash, change_summary, created_by_name, created_at
           FROM agreement_versions
           WHERE agreement_id = $1::uuid
           ORDER BY version_number DESC`,
          [agreementId],
        ),
      ]);
      return {
        modification_requests: reqRes.rows,
        versions: verRes.rows,
      };
    });
  }

  private async applyVersionUpdateInTx(
    client: PoolClient,
    params: {
      tenantId: string;
      agreement: any;
      user: { id: string; email?: string; fullName?: string; role?: string };
      updatedContent: string;
      updatedFeeAmount?: number;
      updatedPeriod?: string;
      changeSummary: string;
      ip?: string;
    },
  ) {
    const prevVersion = Number(params.agreement.current_version || 1);
    const nextVersion = prevVersion + 1;
    const newHash = this.sha256(params.updatedContent);
    const nextFee = params.updatedFeeAmount !== undefined ? params.updatedFeeAmount : params.agreement.fee_amount;
    const nextPeriod = params.updatedPeriod !== undefined ? params.updatedPeriod : params.agreement.period;

    // 1. Preserve previous version snapshot immutably
    await client.query(
      `INSERT INTO agreement_versions
       (agreement_id, tenant_id, version_number, content, document_hash, fee_amount, period, created_by_user_id, created_by_name, change_summary, offer_details)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8::uuid, $9, $10, $11::jsonb)
       ON CONFLICT (agreement_id, version_number) DO NOTHING`,
      [
        params.agreement.id,
        params.tenantId,
        prevVersion,
        params.agreement.content,
        params.agreement.document_hash,
        params.agreement.fee_amount,
        params.agreement.period,
        params.user.id,
        params.user.fullName || params.user.email || 'Workspace Owner',
        `Preserved before updating to v${nextVersion}: ${params.changeSummary}`,
        params.agreement.offer_details ? JSON.stringify(params.agreement.offer_details) : null,
      ],
    );

    // 2. Update agreement to new version
    const updAgr = await client.query(
      `UPDATE agreements
       SET content = $2,
           document_hash = $3,
           fee_amount = $4,
           period = $5,
           current_version = $6,
           updated_at = NOW()
       WHERE id = $1::uuid
       RETURNING *`,
      [params.agreement.id, params.updatedContent, newHash, nextFee, nextPeriod, nextVersion],
    );

    await client.query(
      `INSERT INTO agreement_events (tenant_id, agreement_id, actor_id, title, description, event_type, ip_address, document_hash)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, 'version_updated', $6, $7)`,
      [
        params.tenantId,
        params.agreement.id,
        params.user.id,
        `Agreement Updated to Version ${nextVersion}`,
        params.changeSummary,
        params.ip || '0.0.0.0',
        newHash,
      ],
    );

    return updAgr.rows[0];
  }

  async approveRequest(
    tenantId: string,
    user: { id: string; email?: string; fullName?: string; role?: string },
    agreementId: string,
    requestId: string,
    input: {
      owner_response?: string;
      apply_correction?: boolean;
      updated_content?: string;
      updated_fee_amount?: number;
      updated_period?: string;
    },
    ip?: string,
  ) {
    const result = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const agreement = await this.resolveAgreement(client, tenantId, agreementId, true);
      const resolvedId = agreement.id;
      await this.ensureNoExistingSignatures(client, resolvedId, agreement.status);

      const reqRes = await client.query(
        `SELECT * FROM agreement_modification_requests WHERE id = $1::uuid AND agreement_id = $2::uuid FOR UPDATE`,
        [requestId, resolvedId],
      );
      if (reqRes.rows.length === 0) throw new NotFoundException('Modification request not found.');
      const modReq = reqRes.rows[0];
      const shouldApply = Boolean(input.apply_correction || input.updated_content);

      if (modReq.status === 'applied' || modReq.status === 'rejected') {
        throw new ConflictException(`Modification request is already ${modReq.status}.`);
      }
      if (modReq.status === 'approved' && !shouldApply) {
        throw new ConflictException('Modification request is already approved.');
      }

      let updatedAgreement = agreement;
      let nextStatus = 'approved';
      let appliedVersion: number | null = null;

      if (shouldApply) {
        const nextContent = String(input.updated_content ?? agreement.content).trim();
        if (!nextContent) {
          throw new BadRequestException('Updated agreement content cannot be empty.');
        }
        const contentChanged = nextContent !== String(agreement.content);
        const feeChanged =
          input.updated_fee_amount !== undefined && Number(input.updated_fee_amount) !== Number(agreement.fee_amount);
        const periodChanged =
          input.updated_period !== undefined && String(input.updated_period) !== String(agreement.period);
        if (!contentChanged && !feeChanged && !periodChanged) {
          throw new BadRequestException('Updated agreement must modify content, fee, or period before publishing a new version.');
        }
        updatedAgreement = await this.applyVersionUpdateInTx(client, {
          tenantId,
          agreement,
          user,
          updatedContent: nextContent,
          updatedFeeAmount: input.updated_fee_amount,
          updatedPeriod: input.updated_period,
          changeSummary: `Applied approved correction for "${modReq.field_or_section}"`,
          ip,
        });
        nextStatus = 'applied';
        appliedVersion = Number(updatedAgreement.current_version);
      }

      const updReq = await client.query(
        `UPDATE agreement_modification_requests
         SET status = $2,
             owner_response = $3,
             reviewed_by_user_id = $4::uuid,
             reviewed_by_name = $5,
             reviewed_at = NOW(),
             applied_version = $6,
             updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING *`,
        [
          requestId,
          nextStatus,
          input.owner_response?.trim() || (shouldApply ? 'Correction applied and new version published.' : 'Approved.'),
          user.id,
          user.fullName || user.email || 'Workspace Owner',
          appliedVersion,
        ],
      );

      await client.query(
        `INSERT INTO audit_logs (tenant_id, actor_id, actor_email, actor_role, action, target_type, target_id, reason, metadata)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'agreement', $6::text, $7, $8::jsonb)`,
        [
          tenantId,
          user.id,
          user.email || 'owner@gsign.in',
          user.role || 'Company Admin',
          shouldApply ? 'AGREEMENT_MODIFICATION_APPLIED' : 'AGREEMENT_MODIFICATION_APPROVED',
          agreementId,
          input.owner_response?.trim() || null,
          JSON.stringify({ request_id: requestId, applied_version: appliedVersion }),
        ],
      );

      return { request: updReq.rows[0], agreement: updatedAgreement };
    });

    await this.notifyEmail(
      result.request.requester_email,
      result.agreement.agreement_number,
      result.request.requester_name,
      result.request.status === 'applied'
        ? `Agreement Updated (v${result.agreement.current_version}) — Review Required`
        : `Modification Request Approved`,
      result.request.status === 'applied'
        ? `Your modification request for "${result.request.field_or_section}" has been applied. Agreement ${result.agreement.agreement_number} is now at Version ${result.agreement.current_version}. Please review the updated agreement before signing.`
        : `Your modification request for "${result.request.field_or_section}" has been approved.`,
    );

    return result;
  }

  async rejectRequest(
    tenantId: string,
    user: { id: string; email?: string; fullName?: string; role?: string },
    agreementId: string,
    requestId: string,
    input: { reason: string },
    ip?: string,
  ) {
    const reason = String(input.reason || '').trim();
    if (reason.length < 3) {
      throw new BadRequestException('A rejection reason (at least 3 characters) is required.');
    }

    const result = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const agreement = await this.resolveAgreement(client, tenantId, agreementId, true);
      const resolvedId = agreement.id;
      await this.ensureNoExistingSignatures(client, resolvedId, agreement.status);

      const existingReq = await client.query(
        `SELECT * FROM agreement_modification_requests WHERE id = $1::uuid AND agreement_id = $2::uuid FOR UPDATE`,
        [requestId, resolvedId],
      );
      if (existingReq.rows.length === 0) throw new NotFoundException('Modification request not found.');
      if (existingReq.rows[0].status !== 'pending') {
        throw new ConflictException(`Cannot reject a modification request that is already ${existingReq.rows[0].status}.`);
      }

      const updReq = await client.query(
        `UPDATE agreement_modification_requests
         SET status = 'rejected',
             owner_response = $3,
             reviewed_by_user_id = $4::uuid,
             reviewed_by_name = $5,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE id = $1::uuid AND agreement_id = $2::uuid
         RETURNING *`,
        [requestId, agreementId, reason, user.id, user.fullName || user.email || 'Workspace Owner'],
      );

      await client.query(
        `INSERT INTO agreement_events (tenant_id, agreement_id, actor_id, title, description, event_type, ip_address, document_hash)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'Modification Request Rejected', $4, 'modification_rejected', $5, $6)`,
        [
          tenantId,
          agreementId,
          user.id,
          `Rejected modification request for "${updReq.rows[0].field_or_section}": ${reason}`,
          ip || '0.0.0.0',
          agreement.document_hash,
        ],
      );

      await client.query(
        `INSERT INTO audit_logs (tenant_id, actor_id, actor_email, actor_role, action, target_type, target_id, reason, metadata)
         VALUES ($1::uuid, $2::uuid, $3, $4, 'AGREEMENT_MODIFICATION_REJECTED', 'agreement', $5::text, $6, $7::jsonb)`,
        [
          tenantId,
          user.id,
          user.email || 'owner@gsign.in',
          user.role || 'Company Admin',
          agreementId,
          reason,
          JSON.stringify({ request_id: requestId }),
        ],
      );

      return { request: updReq.rows[0], agreement };
    });

    await this.notifyEmail(
      result.request.requester_email,
      result.agreement.agreement_number,
      result.request.requester_name,
      `Modification Request Rejected`,
      `Your modification request for "${result.request.field_or_section}" was rejected.\nReason: ${reason}`,
    );

    return result.request;
  }

  async markRecipientVersionReviewed(
    ctx: { tenantId: string; agreementId: string; recipientId: string },
    reviewedVersion: number,
    ip?: string,
  ) {
    return this.db.executeWithTenantContext(ctx.tenantId, async (client) => {
      const agrRes = await client.query(
        `SELECT id, current_version, document_hash FROM agreements WHERE id = $1::uuid FOR UPDATE`,
        [ctx.agreementId],
      );
      if (agrRes.rows.length === 0) throw new NotFoundException('Agreement not found.');
      const currentVersion = Number(agrRes.rows[0].current_version || 1);
      if (Number(reviewedVersion) !== currentVersion) {
        throw new ConflictException(`Agreement is now at version ${currentVersion}; please reload and review the latest version.`);
      }

      const recRes = await client.query(
        `UPDATE signing_recipients
         SET last_reviewed_version = $2, updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING id, email, name, last_reviewed_version`,
        [ctx.recipientId, currentVersion],
      );

      await client.query(
        `INSERT INTO agreement_events (tenant_id, agreement_id, title, description, event_type, ip_address, document_hash)
         VALUES ($1::uuid, $2::uuid, $3, $4, 'version_reviewed', $5, $6)`,
        [
          ctx.tenantId,
          ctx.agreementId,
          `Updated Version ${currentVersion} Reviewed`,
          `${recRes.rows[0]?.name || 'Recipient'} reviewed and acknowledged version ${currentVersion} before signing.`,
          ip || '0.0.0.0',
          agrRes.rows[0].document_hash,
        ],
      );

      return { reviewed_version: currentVersion };
    });
  }

  async downloadAttachment(
    tenantId: string,
    agreementId: string,
    requestId: string,
    recipientId?: string,
  ) {
    const meta = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const agreement = await this.resolveAgreement(client, tenantId, agreementId, false);
      const res = await client.query(
        `SELECT attachment_name, attachment_mime_type, attachment_storage_key, recipient_id
         FROM agreement_modification_requests
         WHERE id = $1::uuid AND agreement_id = $2::uuid AND tenant_id = $3::uuid
         LIMIT 1`,
        [requestId, agreement.id, tenantId],
      );
      if (res.rows.length === 0 || !res.rows[0].attachment_storage_key) {
        throw new NotFoundException('Modification attachment not found.');
      }
      if (recipientId && res.rows[0].recipient_id !== recipientId) {
        throw new ForbiddenException('You are not authorized to access this attachment.');
      }
      return res.rows[0];
    });

    const parts = String(meta.attachment_storage_key).split('|');
    const [provider, bucket, key] =
      parts.length >= 3
        ? [parts[0], parts[1], parts.slice(2).join('|')]
        : ['local_private', 'local-private-vault', meta.attachment_storage_key];
    const buffer = await this.storageService.getPrivateObjectBuffer(provider, bucket, key);
    return {
      buffer,
      fileName: meta.attachment_name || 'attachment',
      mimeType: meta.attachment_mime_type || 'application/octet-stream',
    };
  }
}
