import {
  BadRequestException,
  GoneException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../database/database.service';
import { StorageService } from '../documents/storage.service';
import { EmailService } from '../notifications/email.service';
import { RedisService } from '../redis/redis.service';
import {
  INTERVIEW_FORM_STATUSES,
  INTERVIEW_SUBMISSION_STATUSES,
  InterviewFormFieldDefinition,
  InterviewFormStatus,
  InterviewSubmissionStatus,
  validateResumeBuffer,
} from './interview-forms.types';

export interface CreateOrUpdateInterviewFormInput {
  title: string;
  description?: string;
  company_name?: string;
  logo_data_url?: string | null;
  privacy_policy_url?: string | null;
  fields: InterviewFormFieldDefinition[];
  status?: InterviewFormStatus;
  notification_enabled?: boolean;
  notification_emails?: string[];
  send_candidate_confirmation?: boolean;
  retention_days?: number;
}

@Injectable()
export class InterviewFormsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storageService: StorageService,
    @Optional() private readonly emailService?: EmailService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  private hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  private readonly devEphemeralKey = crypto.randomBytes(32);

  private getEncryptionKey(): Buffer {
    const raw =
      process.env.NOTIFICATION_ENCRYPTION_KEY?.trim() ||
      process.env.JWT_SECRET?.trim();
    if (!raw) {
      if (process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)) {
        throw new ServiceUnavailableException(
          'NOTIFICATION_ENCRYPTION_KEY must be configured in production.',
        );
      }
      return this.devEphemeralKey;
    }
    return crypto.createHash('sha256').update(raw).digest();
  }

  private encryptPublicToken(rawToken: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.getEncryptionKey(), iv);
    const enc = Buffer.concat([cipher.update(rawToken, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
  }

  private decryptPublicToken(ciphertext: string | null | undefined): string | null {
    if (!ciphertext) return null;
    try {
      const [ivB64, tagB64, dataB64] = ciphertext.split('.');
      if (!ivB64 || !tagB64 || !dataB64) return null;
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        this.getEncryptionKey(),
        Buffer.from(ivB64, 'base64url'),
      );
      decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
      const dec = Buffer.concat([
        decipher.update(Buffer.from(dataB64, 'base64url')),
        decipher.final(),
      ]);
      return dec.toString('utf8');
    } catch {
      return null;
    }
  }

  private async enforceRateLimit(key: string, limit: number, windowSeconds: number): Promise<void> {
    if (!this.redis || typeof (this.redis as any).incr !== 'function') return;
    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, windowSeconds);
    }
    if (count > limit) {
      throw new HttpException(
        'Too many requests. Please wait a moment and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private normalizeFields(fields: any[]): InterviewFormFieldDefinition[] {
    if (!Array.isArray(fields) || fields.length === 0) {
      throw new BadRequestException('At least one form field is required.');
    }
    return fields.map((f, idx) => {
      const label = String(f?.label || '').trim();
      if (!label) {
        throw new BadRequestException(`Field #${idx + 1} is missing a label.`);
      }
      const id = String(f?.id || `field-${idx + 1}`).trim();
      const key = String(f?.key || id).trim();
      const type = String(f?.type || 'short_text').trim() as any;
      return {
        id,
        key,
        type,
        label,
        placeholder: f?.placeholder ? String(f.placeholder).trim() : undefined,
        help_text: f?.help_text ? String(f.help_text).trim() : undefined,
        required: Boolean(f?.required),
        options: Array.isArray(f?.options)
          ? f.options.map((o: any) => String(o).trim()).filter(Boolean)
          : undefined,
        order: Number.isFinite(Number(f?.order)) ? Number(f.order) : idx + 1,
      };
    });
  }

  private normalizeEmails(emails?: string[]): string[] {
    if (!Array.isArray(emails)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of emails) {
      const clean = String(raw || '').trim().toLowerCase();
      if (clean && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    }
    return out;
  }

  private mapFormRow(row: any, originUrl = 'https://www.gsign.in') {
    const token = this.decryptPublicToken(row.public_token_encrypted);
    const cleanOrigin = originUrl.replace(/\/+$/, '');
    return {
      id: row.id,
      title: row.title,
      description: row.description || '',
      company_name: row.company_name,
      logo_data_url: row.logo_data_url || null,
      privacy_policy_url: row.privacy_policy_url || null,
      fields: Array.isArray(row.fields_json) ? row.fields_json : [],
      status: row.status,
      public_token: token,
      public_url: token ? `${cleanOrigin}/apply/${token}` : null,
      notification_enabled: Boolean(row.notification_enabled),
      notification_emails: Array.isArray(row.notification_emails) ? row.notification_emails : [],
      send_candidate_confirmation: Boolean(row.send_candidate_confirmation),
      retention_days: Number(row.retention_days || 365),
      submission_count: Number(row.submission_count || 0),
      published_at: row.published_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  async listForms(tenantId: string, originUrl?: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT f.*,
                (SELECT COUNT(*)::int FROM interview_submissions s WHERE s.form_id = f.id AND s.status <> 'Archived') AS live_submission_count
         FROM interview_forms f
         WHERE f.tenant_id = $1::uuid
         ORDER BY f.updated_at DESC, f.created_at DESC`,
        [tenantId],
      );
      return res.rows.map((r) => ({
        ...this.mapFormRow(r, originUrl),
        submission_count: Number(r.live_submission_count ?? r.submission_count ?? 0),
      }));
    });
  }

  async createForm(
    tenantId: string,
    userId: string | null,
    dto: CreateOrUpdateInterviewFormInput,
    originUrl?: string,
  ) {
    const title = String(dto.title || '').trim();
    if (!title) {
      throw new BadRequestException('Interview form title is required.');
    }
    const fields = this.normalizeFields(dto.fields);
    const status: InterviewFormStatus =
      dto.status && INTERVIEW_FORM_STATUSES.includes(dto.status) ? dto.status : 'draft';
    const notificationEmails = this.normalizeEmails(dto.notification_emails);
    const retentionDays = Math.max(1, Math.min(3650, Number(dto.retention_days || 365)));

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const tenantRes = await client.query(`SELECT name FROM tenants WHERE id = $1::uuid`, [tenantId]);
      const companyName =
        String(dto.company_name || '').trim() || tenantRes.rows[0]?.name || 'Company';

      let tokenHash: string | null = null;
      let tokenEnc: string | null = null;
      let publishedAt: Date | null = null;
      if (status === 'published') {
        const rawToken = crypto.randomBytes(24).toString('base64url');
        tokenHash = this.hashToken(rawToken);
        tokenEnc = this.encryptPublicToken(rawToken);
        publishedAt = new Date();
      }

      const insRes = await client.query(
        `INSERT INTO interview_forms (
           tenant_id, title, description, company_name, logo_data_url, privacy_policy_url,
           fields_json, status, public_token_hash, public_token_encrypted,
           notification_enabled, notification_emails, send_candidate_confirmation,
           retention_days, created_by, published_at
         )
         VALUES (
           $1::uuid, $2, $3, $4, $5, $6,
           $7::jsonb, $8, $9, $10,
           $11, $12::text[], $13,
           $14, $15::uuid, $16
         )
         RETURNING *`,
        [
          tenantId,
          title,
          String(dto.description || '').trim(),
          companyName,
          dto.logo_data_url || null,
          dto.privacy_policy_url || null,
          JSON.stringify(fields),
          status,
          tokenHash,
          tokenEnc,
          dto.notification_enabled !== false,
          notificationEmails,
          dto.send_candidate_confirmation !== false,
          retentionDays,
          userId || null,
          publishedAt,
        ],
      );

      return this.mapFormRow(insRes.rows[0], originUrl);
    });
  }

  async updateForm(
    tenantId: string,
    formId: string,
    dto: Partial<CreateOrUpdateInterviewFormInput>,
    originUrl?: string,
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM interview_forms WHERE id = $1::uuid AND tenant_id = $2::uuid FOR UPDATE`,
        [formId, tenantId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new NotFoundException('Interview form not found.');
      }

      const nextTitle = dto.title !== undefined ? String(dto.title).trim() : existing.title;
      if (!nextTitle) throw new BadRequestException('Interview form title cannot be empty.');
      const nextFields = dto.fields !== undefined ? this.normalizeFields(dto.fields) : existing.fields_json;
      const nextStatus: InterviewFormStatus =
        dto.status && INTERVIEW_FORM_STATUSES.includes(dto.status) ? dto.status : existing.status;

      let nextTokenHash = existing.public_token_hash;
      let nextTokenEnc = existing.public_token_encrypted;
      let nextPublishedAt = existing.published_at;
      if (nextStatus === 'published' && !nextTokenHash) {
        const rawToken = crypto.randomBytes(24).toString('base64url');
        nextTokenHash = this.hashToken(rawToken);
        nextTokenEnc = this.encryptPublicToken(rawToken);
        nextPublishedAt = new Date();
      }

      const updRes = await client.query(
        `UPDATE interview_forms
         SET title = $2,
             description = $3,
             company_name = $4,
             logo_data_url = $5,
             privacy_policy_url = $6,
             fields_json = $7::jsonb,
             status = $8,
             public_token_hash = $9,
             public_token_encrypted = $10,
             notification_enabled = $11,
             notification_emails = $12::text[],
             send_candidate_confirmation = $13,
             retention_days = $14,
             published_at = $15,
             updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING *`,
        [
          formId,
          nextTitle,
          dto.description !== undefined ? String(dto.description).trim() : existing.description,
          dto.company_name !== undefined ? String(dto.company_name).trim() || existing.company_name : existing.company_name,
          dto.logo_data_url !== undefined ? dto.logo_data_url : existing.logo_data_url,
          dto.privacy_policy_url !== undefined ? dto.privacy_policy_url : existing.privacy_policy_url,
          JSON.stringify(nextFields),
          nextStatus,
          nextTokenHash,
          nextTokenEnc,
          dto.notification_enabled !== undefined ? Boolean(dto.notification_enabled) : existing.notification_enabled,
          dto.notification_emails !== undefined
            ? this.normalizeEmails(dto.notification_emails)
            : existing.notification_emails,
          dto.send_candidate_confirmation !== undefined
            ? Boolean(dto.send_candidate_confirmation)
            : existing.send_candidate_confirmation,
          dto.retention_days !== undefined
            ? Math.max(1, Math.min(3650, Number(dto.retention_days)))
            : existing.retention_days,
          nextPublishedAt,
        ],
      );

      return this.mapFormRow(updRes.rows[0], originUrl);
    });
  }

  async regeneratePublicToken(tenantId: string, formId: string, originUrl?: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const rawToken = crypto.randomBytes(24).toString('base64url');
      const tokenHash = this.hashToken(rawToken);
      const tokenEnc = this.encryptPublicToken(rawToken);

      const updRes = await client.query(
        `UPDATE interview_forms
         SET public_token_hash = $3,
             public_token_encrypted = $4,
             status = CASE WHEN status = 'draft' THEN 'published' ELSE status END,
             published_at = COALESCE(published_at, NOW()),
             updated_at = NOW()
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         RETURNING *`,
        [formId, tenantId, tokenHash, tokenEnc],
      );
      if (!updRes.rows[0]) {
        throw new NotFoundException('Interview form not found.');
      }
      return this.mapFormRow(updRes.rows[0], originUrl);
    });
  }

  async deleteForm(tenantId: string, formId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const delRes = await client.query(
        `DELETE FROM interview_forms WHERE id = $1::uuid AND tenant_id = $2::uuid RETURNING id`,
        [formId, tenantId],
      );
      if (!delRes.rows[0]) {
        throw new NotFoundException('Interview form not found.');
      }
      return { deleted: true, id: formId };
    });
  }

  // =========================================================================
  // PUBLIC CANDIDATE FORM ENDPOINTS (NO AUTH, STRICTLY SANITIZED)
  // =========================================================================

  async getPublicFormByToken(rawToken: string, ip?: string) {
    await this.enforceRateLimit(`rate:interview:view:ip:${ip || 'unknown'}`, 60, 60);
    const cleanToken = String(rawToken || '').trim();
    if (!cleanToken || cleanToken.length < 16) {
      throw new NotFoundException('Interview form link is invalid.');
    }

    const tokenHash = this.hashToken(cleanToken);
    const row = await this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `SELECT title, description, company_name, logo_data_url, privacy_policy_url, fields_json, status
         FROM interview_forms
         WHERE public_token_hash = $1
         LIMIT 1`,
        [tokenHash],
      );
      return res.rows[0] || null;
    });

    if (!row) {
      throw new NotFoundException('Interview form link is invalid or has been regenerated.');
    }
    if (row.status !== 'published') {
      throw new GoneException(
        row.status === 'closed'
          ? 'This interview form is closed and no longer accepting applications.'
          : 'This interview form is currently inactive.',
      );
    }

    return {
      title: row.title,
      description: row.description || '',
      company_name: row.company_name,
      logo_data_url: row.logo_data_url || null,
      privacy_policy_url: row.privacy_policy_url || null,
      fields: Array.isArray(row.fields_json) ? row.fields_json : [],
    };
  }

  async submitPublicForm(
    rawToken: string,
    body: {
      answers_json?: string;
      answers?: Record<string, any>;
      privacy_consent_accepted?: string | boolean;
      idempotency_key?: string;
      _hp_website?: string;
    },
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number } | undefined,
    ip?: string,
    userAgent?: string,
    originUrl = 'https://www.gsign.in',
  ) {
    await this.enforceRateLimit(`rate:interview:submit:ip:${ip || 'unknown'}`, 15, 600);

    if (body?._hp_website && String(body._hp_website).trim().length > 0) {
      throw new BadRequestException('Automated spam submission blocked.');
    }

    const consent =
      body?.privacy_consent_accepted === true ||
      String(body?.privacy_consent_accepted || '').toLowerCase() === 'true';
    if (!consent) {
      throw new BadRequestException('Privacy consent is required to submit this application.');
    }

    const cleanToken = String(rawToken || '').trim();
    if (!cleanToken || cleanToken.length < 16) {
      throw new NotFoundException('Interview form link is invalid.');
    }
    const tokenHash = this.hashToken(cleanToken);

    let parsedAnswers: Record<string, any> = {};
    if (body?.answers && typeof body.answers === 'object') {
      parsedAnswers = body.answers;
    } else if (typeof body?.answers_json === 'string' && body.answers_json.trim()) {
      try {
        parsedAnswers = JSON.parse(body.answers_json);
      } catch {
        throw new BadRequestException('Invalid answers payload.');
      }
    }

    const formRow = await this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `SELECT * FROM interview_forms WHERE public_token_hash = $1 LIMIT 1`,
        [tokenHash],
      );
      return res.rows[0] || null;
    });

    if (!formRow) {
      throw new NotFoundException('Interview form link is invalid or has been regenerated.');
    }
    if (formRow.status !== 'published') {
      throw new GoneException('This interview form is no longer accepting submissions.');
    }

    const idempotencyKey = body?.idempotency_key ? String(body.idempotency_key).trim().slice(0, 120) : null;
    if (idempotencyKey) {
      const existingSub = await this.db.executeWithTenantContext(formRow.tenant_id, async (client) => {
        const res = await client.query(
          `SELECT submission_reference, submitted_at
           FROM interview_submissions
           WHERE form_id = $1::uuid AND idempotency_key = $2
           LIMIT 1`,
          [formRow.id, idempotencyKey],
        );
        return res.rows[0] || null;
      });
      if (existingSub) {
        return {
          deduplicated: true,
          submission_reference: existingSub.submission_reference,
          submitted_at: existingSub.submitted_at,
        };
      }
    }

    const fields: InterviewFormFieldDefinition[] = Array.isArray(formRow.fields_json)
      ? formRow.fields_json
      : [];

    const answerSnapshots: Array<{ field_id: string; label: string; type: string; value: string }> = [];
    let candidateName = '';
    let candidateEmail = '';
    let candidatePhone = '';
    let positionApplied = '';

    for (const field of fields) {
      if (field.type === 'resume_upload') {
        if (field.required && !file) {
          throw new BadRequestException(`Required resume upload (${field.label}) is missing.`);
        }
        answerSnapshots.push({
          field_id: field.id,
          label: field.label,
          type: field.type,
          value: file ? file.originalname : 'Not uploaded',
        });
        continue;
      }

      const rawVal = parsedAnswers[field.id] ?? parsedAnswers[field.key];
      const valStr = Array.isArray(rawVal)
        ? rawVal.map((v) => String(v).trim()).filter(Boolean).join(', ')
        : String(rawVal ?? '').trim();

      if (field.required && !valStr) {
        throw new BadRequestException(`Required field "${field.label}" cannot be empty.`);
      }

      if (field.type === 'email' && valStr && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valStr)) {
        throw new BadRequestException(`Please enter a valid email address for "${field.label}".`);
      }

      if (field.type === 'full_name' && valStr && !candidateName) candidateName = valStr;
      if (field.type === 'email' && valStr && !candidateEmail) candidateEmail = valStr.toLowerCase();
      if (field.type === 'mobile_number' && valStr && !candidatePhone) candidatePhone = valStr;
      if (field.type === 'position_applied' && valStr && !positionApplied) positionApplied = valStr;

      answerSnapshots.push({
        field_id: field.id,
        label: field.label,
        type: field.type,
        value: valStr,
      });
    }

    if (!candidateName) {
      candidateName =
        String(parsedAnswers.full_name || parsedAnswers.name || answerSnapshots[0]?.value || 'Candidate').trim();
    }

    let resumeMeta: {
      provider: string;
      bucket: string;
      key: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      sha256: string;
    } | null = null;

    if (file) {
      const validated = validateResumeBuffer(file.buffer, file.originalname, file.mimetype);
      const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
      const storageKey = `interviews/${formRow.tenant_id}/${formRow.id}/${crypto.randomUUID()}-${validated.safeFileName}`;
      const stored = await this.storageService.putPrivateObject(
        storageKey,
        file.buffer,
        validated.normalizedMime,
        {
          tenant_id: formRow.tenant_id,
          form_id: formRow.id,
          sha256,
        },
      );
      resumeMeta = {
        provider: stored.provider,
        bucket: stored.bucket,
        key: stored.key,
        fileName: validated.safeFileName,
        mimeType: validated.normalizedMime,
        sizeBytes: stored.byteSize,
        sha256,
      };
    }

    const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const submissionReference = `INT-${dateTag}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const inserted = await this.db.executeWithTenantContext(formRow.tenant_id, async (client) => {
      const subRes = await client.query(
        `INSERT INTO interview_submissions (
           tenant_id, form_id, submission_reference, idempotency_key,
           candidate_name, candidate_email, candidate_phone, position_applied,
           answers_json, resume_storage_provider, resume_storage_bucket, resume_storage_key,
           resume_file_name, resume_mime_type, resume_size_bytes, resume_sha256,
           status, privacy_consent_accepted, source_ip, user_agent
         )
         VALUES (
           $1::uuid, $2::uuid, $3, $4,
           $5, $6, $7, $8,
           $9::jsonb, $10, $11, $12,
           $13, $14, $15, $16,
           'New', TRUE, $17, $18
         )
         RETURNING id, submission_reference, submitted_at`,
        [
          formRow.tenant_id,
          formRow.id,
          submissionReference,
          idempotencyKey,
          candidateName,
          candidateEmail || null,
          candidatePhone || null,
          positionApplied || null,
          JSON.stringify(answerSnapshots),
          resumeMeta?.provider || null,
          resumeMeta?.bucket || null,
          resumeMeta?.key || null,
          resumeMeta?.fileName || null,
          resumeMeta?.mimeType || null,
          resumeMeta?.sizeBytes || null,
          resumeMeta?.sha256 || null,
          ip || null,
          userAgent || null,
        ],
      );

      await client.query(
        `UPDATE interview_forms
         SET submission_count = submission_count + 1, updated_at = NOW()
         WHERE id = $1::uuid`,
        [formRow.id],
      );

      await client.query(
        `INSERT INTO audit_logs (actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1, 'Candidate', 'INTERVIEW_FORM_SUBMITTED', 'interview_submission', $2, $3::uuid, $4::jsonb, $5)`,
        [
          candidateEmail || 'candidate@public.gsign.in',
          subRes.rows[0].id,
          formRow.tenant_id,
          JSON.stringify({
            form_id: formRow.id,
            submission_reference: submissionReference,
            has_resume: Boolean(resumeMeta),
          }),
          ip || null,
        ],
      );

      return subRes.rows[0];
    });

    // Dispatch email notifications via existing EmailService + outbox
    if (this.emailService) {
      const cleanOrigin = originUrl.replace(/\/+$/, '');
      if (formRow.notification_enabled && Array.isArray(formRow.notification_emails)) {
        for (const recipientEmail of formRow.notification_emails) {
          await this.emailService
            .sendNotification({
              template: 'interview_submission_received',
              to: recipientEmail,
              tenantId: formRow.tenant_id,
              idempotencyKey: `interview_notify:${inserted.id}:${recipientEmail}`,
              payload: {
                companyName: formRow.company_name,
                formTitle: formRow.title,
                candidateName,
                candidateEmail: candidateEmail || undefined,
                candidatePhone: candidatePhone || undefined,
                positionApplied: positionApplied || undefined,
                submissionReference,
                answers: answerSnapshots.map((a) => ({ label: a.label, value: a.value })),
                dashboardUrl: `${cleanOrigin}/?view=interview_forms`,
                resumeFileName: resumeMeta?.fileName || undefined,
              },
              safeMetadata: { form_id: formRow.id, submission_reference: submissionReference },
            })
            .catch(() => {});
        }
      }

      if (formRow.send_candidate_confirmation && candidateEmail) {
        await this.emailService
          .sendNotification({
            template: 'interview_candidate_confirmation',
            to: candidateEmail,
            tenantId: formRow.tenant_id,
            idempotencyKey: `interview_candidate_ack:${inserted.id}`,
            payload: {
              companyName: formRow.company_name,
              formTitle: formRow.title,
              candidateName,
              positionApplied: positionApplied || undefined,
              submissionReference,
            },
            safeMetadata: { form_id: formRow.id, submission_reference: submissionReference },
          })
          .catch(() => {});
      }
    }

    return {
      deduplicated: false,
      submission_reference: inserted.submission_reference,
      submitted_at: inserted.submitted_at,
    };
  }

  // =========================================================================
  // DASHBOARD SUBMISSIONS MANAGEMENT
  // =========================================================================

  async listSubmissions(
    tenantId: string,
    filters?: {
      formId?: string;
      status?: string;
      search?: string;
      fromDate?: string;
      toDate?: string;
    },
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const conditions = ['s.tenant_id = $1::uuid'];
      const params: any[] = [tenantId];

      if (filters?.formId) {
        params.push(filters.formId);
        conditions.push(`s.form_id = $${params.length}::uuid`);
      }
      if (filters?.status && filters.status !== 'All') {
        params.push(filters.status);
        conditions.push(`s.status = $${params.length}`);
      }
      if (filters?.search?.trim()) {
        params.push(`%${filters.search.trim()}%`);
        const idx = params.length;
        conditions.push(
          `(s.candidate_name ILIKE $${idx} OR COALESCE(s.candidate_email, '') ILIKE $${idx} OR COALESCE(s.position_applied, '') ILIKE $${idx} OR s.submission_reference ILIKE $${idx})`,
        );
      }
      if (filters?.fromDate) {
        params.push(filters.fromDate);
        conditions.push(`s.submitted_at >= $${params.length}::timestamptz`);
      }
      if (filters?.toDate) {
        params.push(filters.toDate);
        conditions.push(`s.submitted_at <= ($${params.length}::date + INTERVAL '1 day')`);
      }

      const res = await client.query(
        `SELECT s.id, s.form_id, f.title AS form_title, s.submission_reference,
                s.candidate_name, s.candidate_email, s.candidate_phone, s.position_applied,
                s.answers_json, s.resume_file_name, s.resume_mime_type, s.resume_size_bytes,
                s.status, s.internal_notes, s.submitted_at, s.updated_at
         FROM interview_submissions s
         JOIN interview_forms f ON f.id = s.form_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY s.submitted_at DESC
         LIMIT 250`,
        params,
      );

      return res.rows;
    });
  }

  async updateSubmission(
    tenantId: string,
    submissionId: string,
    dto: { status?: InterviewSubmissionStatus; internal_notes?: string },
  ) {
    if (dto.status && !INTERVIEW_SUBMISSION_STATUSES.includes(dto.status)) {
      throw new BadRequestException('Invalid submission status.');
    }

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM interview_submissions WHERE id = $1::uuid AND tenant_id = $2::uuid FOR UPDATE`,
        [submissionId, tenantId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new NotFoundException('Candidate submission not found.');
      }

      const updRes = await client.query(
        `UPDATE interview_submissions
         SET status = $2,
             internal_notes = $3,
             updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING id, form_id, submission_reference, candidate_name, candidate_email,
                   candidate_phone, position_applied, answers_json, resume_file_name,
                   status, internal_notes, submitted_at, updated_at`,
        [
          submissionId,
          dto.status || existing.status,
          dto.internal_notes !== undefined ? String(dto.internal_notes) : existing.internal_notes,
        ],
      );
      return updRes.rows[0];
    });
  }

  async deleteSubmission(tenantId: string, submissionId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const delRes = await client.query(
        `DELETE FROM interview_submissions
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         RETURNING id, resume_storage_provider, resume_storage_bucket, resume_storage_key`,
        [submissionId, tenantId],
      );
      const deleted = delRes.rows[0];
      if (!deleted) {
        throw new NotFoundException('Candidate submission not found.');
      }
      if (deleted.resume_storage_provider && deleted.resume_storage_key) {
        await this.storageService
          .deletePrivateObject(
            deleted.resume_storage_provider,
            deleted.resume_storage_bucket || '',
            deleted.resume_storage_key,
          )
          .catch(() => {});
      }
      return { deleted: true, id: submissionId };
    });
  }

  async downloadSubmissionResume(tenantId: string, submissionId: string) {
    const sub = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT resume_storage_provider, resume_storage_bucket, resume_storage_key,
                resume_file_name, resume_mime_type
         FROM interview_submissions
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         LIMIT 1`,
        [submissionId, tenantId],
      );
      return res.rows[0] || null;
    });

    if (!sub || !sub.resume_storage_key) {
      throw new NotFoundException('Resume file not found for this submission.');
    }

    const buffer = await this.storageService.getPrivateObjectBuffer(
      sub.resume_storage_provider,
      sub.resume_storage_bucket || '',
      sub.resume_storage_key,
    );

    return {
      buffer,
      fileName: sub.resume_file_name || 'resume.pdf',
      mimeType: sub.resume_mime_type || 'application/pdf',
    };
  }

  async exportSubmissionsCsv(
    tenantId: string,
    filters?: {
      formId?: string;
      status?: string;
      search?: string;
      fromDate?: string;
      toDate?: string;
    },
  ): Promise<string> {
    const rows = await this.listSubmissions(tenantId, filters);
    const escapeCsv = (val: unknown) => {
      const str = String(val ?? '').replace(/\r?\n/g, ' ');
      if (str.includes(',') || str.includes('"')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Reference',
      'Form Title',
      'Candidate Name',
      'Email',
      'Phone',
      'Position Applied',
      'Status',
      'Resume File',
      'Submitted At',
      'Internal Notes',
      'Responses',
    ];

    const lines = [headers.join(',')];
    for (const r of rows) {
      const answersSummary = Array.isArray(r.answers_json)
        ? r.answers_json.map((a: any) => `${a.label}: ${a.value}`).join(' | ')
        : '';
      lines.push(
        [
          r.submission_reference,
          r.form_title,
          r.candidate_name,
          r.candidate_email || '',
          r.candidate_phone || '',
          r.position_applied || '',
          r.status,
          r.resume_file_name || '',
          r.submitted_at ? new Date(r.submitted_at).toISOString() : '',
          r.internal_notes || '',
          answersSummary,
        ]
          .map(escapeCsv)
          .join(','),
      );
    }

    // UTF-8 BOM for seamless Excel compatibility
    return `\uFEFF${lines.join('\n')}`;
  }
}
