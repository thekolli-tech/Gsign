import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../database/database.service';
import { RedisService } from '../redis/redis.service';

export interface UpdateWhatsAppConfigDto {
  phoneNumberId?: string;
  businessAccountId?: string;
  webhookVerifyToken?: string;
  accessToken?: string;
  appSecret?: string;
  apiVersion?: string;
  isEnabled?: boolean;
  notifyOnSent?: boolean;
  notifyOnViewed?: boolean;
  notifyOnSigned?: boolean;
  notifyOnCompleted?: boolean;
  notifyOnRejected?: boolean;
  fallbackToEmail?: boolean;
}

export interface UpsertWhatsAppTemplateDto {
  template_key:
    | 'agreement_invitation'
    | 'agreement_reminder'
    | 'agreement_completed'
    | 'agreement_rejected'
    | 'agreement_expired';
  meta_template_name: string;
  language_code?: string;
  category?: string;
  approval_status?: 'pending' | 'approved' | 'rejected';
  body_preview?: string;
  variable_order?: string[];
  is_active?: boolean;
}

export const DEFAULT_WHATSAPP_TEMPLATES: Array<{
  template_key: UpsertWhatsAppTemplateDto['template_key'];
  meta_template_name: string;
  body_preview: string;
  variable_order: string[];
}> = [
  {
    template_key: 'agreement_invitation',
    meta_template_name: 'gsign_agreement_invitation',
    body_preview:
      'Hello {{recipient_name}}, {{company_name}} has sent "{{agreement_title}}" for your signature. Sign securely: {{signing_url}}',
    variable_order: ['recipient_name', 'company_name', 'agreement_title', 'signing_url'],
  },
  {
    template_key: 'agreement_reminder',
    meta_template_name: 'gsign_agreement_reminder',
    body_preview:
      'Reminder: Hello {{recipient_name}}, "{{agreement_title}}" from {{company_name}} is awaiting your signature: {{signing_url}}',
    variable_order: ['recipient_name', 'company_name', 'agreement_title', 'signing_url'],
  },
  {
    template_key: 'agreement_completed',
    meta_template_name: 'gsign_agreement_completed',
    body_preview:
      'Hello {{recipient_name}}, "{{agreement_title}}" with {{company_name}} has been completed by all required parties.',
    variable_order: ['recipient_name', 'company_name', 'agreement_title'],
  },
  {
    template_key: 'agreement_rejected',
    meta_template_name: 'gsign_agreement_rejected',
    body_preview:
      'Update: "{{agreement_title}}" for {{company_name}} was declined by {{recipient_name}}.',
    variable_order: ['recipient_name', 'company_name', 'agreement_title'],
  },
  {
    template_key: 'agreement_expired',
    meta_template_name: 'gsign_agreement_expired',
    body_preview:
      'Notice: The signing link for "{{agreement_title}}" from {{company_name}} has expired.',
    variable_order: ['recipient_name', 'company_name', 'agreement_title'],
  },
];

@Injectable()
export class WhatsAppService {
  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  private runWithTenant<T = any>(
    tenantId: string,
    fn: (client: {
      query: (sql: string, params?: any[]) => Promise<{ rows: any[]; rowCount?: number }>;
    }) => Promise<T>,
  ): Promise<T> {
    if (typeof this.db.executeWithTenantContext === 'function') {
      return this.db.executeWithTenantContext(tenantId, fn);
    }
    return fn({ query: this.db.query.bind(this.db) });
  }

  private readonly devEphemeralKey = crypto.randomBytes(32);

  private getEncKey(): Buffer {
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

  private encryptSecret(value?: string | null): string | null {
    const clean = value?.trim();
    if (!clean) return null;
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.getEncKey(), iv);
    const enc = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
  }

  private decryptSecret(ciphertext?: string | null): string | null {
    if (!ciphertext) return null;
    try {
      const [ivB64, tagB64, dataB64] = ciphertext.split('.');
      if (!ivB64 || !tagB64 || !dataB64) return null;
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        this.getEncKey(),
        Buffer.from(ivB64, 'base64url'),
      );
      decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
      return Buffer.concat([
        decipher.update(Buffer.from(dataB64, 'base64url')),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      return null;
    }
  }

  normalizePhoneE164(rawPhone: string): string {
    const cleaned = String(rawPhone || '').replace(/[\s\-().]/g, '');
    if (!cleaned) {
      throw new BadRequestException('Recipient WhatsApp phone number is required.');
    }
    let e164 = cleaned;
    if (!e164.startsWith('+')) {
      // Default 10-digit Indian mobile numbers to +91
      e164 = /^\d{10}$/.test(e164) ? `+91${e164}` : `+${e164}`;
    }
    if (!/^\+[1-9]\d{7,14}$/.test(e164)) {
      throw new BadRequestException(
        'Invalid international phone number. Use E.164 format (e.g. +919876543210).',
      );
    }
    return e164;
  }

  renderTemplateParameters(
    variableOrder: string[],
    variables: Record<string, string>,
  ): Array<{ type: 'text'; text: string }> {
    return (variableOrder || []).map((key) => ({
      type: 'text',
      text: String(variables[key] ?? '—').slice(0, 500),
    }));
  }

  async getConfig(tenantId: string) {
    const res = await this.runWithTenant(tenantId, (client) =>
      client.query(
        `SELECT tenant_id, phone_number_id, business_account_id, webhook_verify_token,
                is_enabled, status, metadata, api_version,
                (access_token_ciphertext IS NOT NULL) AS has_tenant_token,
                (app_secret_ciphertext IS NOT NULL) AS has_tenant_secret,
                notify_on_sent, notify_on_viewed, notify_on_signed,
                notify_on_completed, notify_on_rejected, fallback_to_email, updated_at
         FROM whatsapp_configs
         WHERE tenant_id = $1::uuid`,
        [tenantId],
      ),
    );

    const envTokenConfigured = Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim());
    const envPhoneConfigured = Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID?.trim());
    const webhookUrl = `${(process.env.APP_URL || 'https://www.gsign.in').replace(/\/+$/, '')}/api/v1/ai/whatsapp/webhook`;

    if (res.rows.length === 0) {
      const generatedToken = crypto.randomBytes(16).toString('hex');
      return {
        tenant_id: tenantId,
        phone_number_id: process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '',
        business_account_id: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() || '',
        webhook_verify_token:
          process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() || `gsign_wa_${generatedToken}`,
        api_version: process.env.WHATSAPP_API_VERSION?.trim() || 'v21.0',
        is_enabled: false,
        status: envTokenConfigured && envPhoneConfigured ? 'env_ready' : 'unconfigured',
        access_token_configured: envTokenConfigured,
        app_secret_configured: Boolean(process.env.WHATSAPP_APP_SECRET?.trim()),
        notify_on_sent: true,
        notify_on_viewed: true,
        notify_on_signed: true,
        notify_on_completed: true,
        notify_on_rejected: true,
        fallback_to_email: true,
        webhook_url: webhookUrl,
      };
    }

    const row = res.rows[0];
    return {
      ...row,
      access_token_configured: Boolean(row.has_tenant_token || envTokenConfigured),
      app_secret_configured: Boolean(
        row.has_tenant_secret || process.env.WHATSAPP_APP_SECRET?.trim(),
      ),
      webhook_url: webhookUrl,
    };
  }

  async updateConfig(tenantId: string, dto: UpdateWhatsAppConfigDto) {
    const encToken = dto.accessToken ? this.encryptSecret(dto.accessToken) : null;
    const encSecret = dto.appSecret ? this.encryptSecret(dto.appSecret) : null;
    const phoneId = dto.phoneNumberId?.trim() || null;

    const res = await this.runWithTenant(tenantId, (client) =>
      client.query(
        `INSERT INTO whatsapp_configs (
           tenant_id, phone_number_id, business_account_id, webhook_verify_token,
           is_enabled, status, api_version, access_token_ciphertext, app_secret_ciphertext,
           notify_on_sent, notify_on_viewed, notify_on_signed, notify_on_completed,
           notify_on_rejected, fallback_to_email, updated_at
         )
         VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW())
         ON CONFLICT (tenant_id) DO UPDATE SET
           phone_number_id = COALESCE(EXCLUDED.phone_number_id, whatsapp_configs.phone_number_id),
           business_account_id = COALESCE(EXCLUDED.business_account_id, whatsapp_configs.business_account_id),
           webhook_verify_token = COALESCE(EXCLUDED.webhook_verify_token, whatsapp_configs.webhook_verify_token),
           is_enabled = EXCLUDED.is_enabled,
           status = EXCLUDED.status,
           api_version = EXCLUDED.api_version,
           access_token_ciphertext = COALESCE(EXCLUDED.access_token_ciphertext, whatsapp_configs.access_token_ciphertext),
           app_secret_ciphertext = COALESCE(EXCLUDED.app_secret_ciphertext, whatsapp_configs.app_secret_ciphertext),
           notify_on_sent = EXCLUDED.notify_on_sent,
           notify_on_viewed = EXCLUDED.notify_on_viewed,
           notify_on_signed = EXCLUDED.notify_on_signed,
           notify_on_completed = EXCLUDED.notify_on_completed,
           notify_on_rejected = EXCLUDED.notify_on_rejected,
           fallback_to_email = EXCLUDED.fallback_to_email,
           updated_at = NOW()
         RETURNING tenant_id, phone_number_id, business_account_id, webhook_verify_token,
                   is_enabled, status, api_version, notify_on_sent, notify_on_viewed,
                   notify_on_signed, notify_on_completed, notify_on_rejected, fallback_to_email, updated_at`,
        [
          tenantId,
          phoneId,
          dto.businessAccountId?.trim() || null,
          dto.webhookVerifyToken?.trim() || `gsign_wa_${crypto.randomBytes(16).toString('hex')}`,
          Boolean(dto.isEnabled),
          phoneId || process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ? 'connected' : 'unconfigured',
          dto.apiVersion?.trim() || 'v21.0',
          encToken,
          encSecret,
          dto.notifyOnSent !== false,
          dto.notifyOnViewed !== false,
          dto.notifyOnSigned !== false,
          dto.notifyOnCompleted !== false,
          dto.notifyOnRejected !== false,
          dto.fallbackToEmail !== false,
        ],
      ),
    );

    return res.rows[0];
  }

  async listTemplates(tenantId: string) {
    const res = await this.runWithTenant(tenantId, (client) =>
      client.query(
        `SELECT id, template_key, meta_template_name, language_code, category,
                approval_status, body_preview, variable_order, is_active, updated_at
         FROM whatsapp_templates
         WHERE tenant_id = $1::uuid
         ORDER BY template_key ASC`,
        [tenantId],
      ),
    );

    const existingMap = new Map(res.rows.map((r) => [r.template_key, r]));
    return DEFAULT_WHATSAPP_TEMPLATES.map((def) => {
      const saved = existingMap.get(def.template_key);
      return (
        saved || {
          id: null,
          template_key: def.template_key,
          meta_template_name: def.meta_template_name,
          language_code: 'en',
          category: 'UTILITY',
          approval_status: 'pending',
          body_preview: def.body_preview,
          variable_order: def.variable_order,
          is_active: true,
        }
      );
    });
  }

  async upsertTemplate(tenantId: string, dto: UpsertWhatsAppTemplateDto) {
    if (!dto?.template_key || !dto?.meta_template_name?.trim()) {
      throw new BadRequestException('template_key and meta_template_name are required.');
    }
    const approval =
      dto.approval_status && ['pending', 'approved', 'rejected'].includes(dto.approval_status)
        ? dto.approval_status
        : 'pending';

    const res = await this.runWithTenant(tenantId, (client) =>
      client.query(
        `INSERT INTO whatsapp_templates (
           tenant_id, template_key, meta_template_name, language_code, category,
           approval_status, body_preview, variable_order, is_active, updated_at
         )
         VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8::text[], $9, NOW())
         ON CONFLICT (tenant_id, template_key) DO UPDATE SET
           meta_template_name = EXCLUDED.meta_template_name,
           language_code = EXCLUDED.language_code,
           category = EXCLUDED.category,
           approval_status = EXCLUDED.approval_status,
           body_preview = EXCLUDED.body_preview,
           variable_order = EXCLUDED.variable_order,
           is_active = EXCLUDED.is_active,
           updated_at = NOW()
         RETURNING *`,
        [
          tenantId,
          dto.template_key,
          dto.meta_template_name.trim(),
          dto.language_code?.trim() || 'en',
          dto.category?.trim() || 'UTILITY',
          approval,
          dto.body_preview?.trim() || '',
          Array.isArray(dto.variable_order) ? dto.variable_order : [],
          dto.is_active !== false,
        ],
      ),
    );
    return res.rows[0];
  }

  async sendTemplateMessage(
    tenantId: string,
    params: {
      templateKey: UpsertWhatsAppTemplateDto['template_key'];
      recipientPhone: string;
      variables: Record<string, string>;
      agreementId?: string | null;
      recipientId?: string | null;
      idempotencyKey?: string | null;
    },
  ) {
    const phoneE164 = this.normalizePhoneE164(params.recipientPhone);

    const resolved = await this.runWithTenant(tenantId, async (client) => {
      if (params.idempotencyKey) {
        const dup = await client.query(
          `SELECT id, status, meta_message_id FROM whatsapp_messages
           WHERE tenant_id = $1::uuid AND idempotency_key = $2 LIMIT 1`,
          [tenantId, params.idempotencyKey],
        );
        if (dup.rows[0]) {
          return { deduplicated: true, existing: dup.rows[0] };
        }
      }

      const cfgRes = await client.query(
        `SELECT * FROM whatsapp_configs WHERE tenant_id = $1::uuid LIMIT 1`,
        [tenantId],
      );
      const cfg = cfgRes.rows[0] || null;

      const tplRes = await client.query(
        `SELECT * FROM whatsapp_templates
         WHERE tenant_id = $1::uuid AND template_key = $2 LIMIT 1`,
        [tenantId, params.templateKey],
      );
      const tpl = tplRes.rows[0] || null;

      return { deduplicated: false, cfg, tpl };
    });

    if (resolved.deduplicated) {
      return {
        delivered: resolved.existing.status === 'sent' || resolved.existing.status === 'delivered',
        deduplicated: true,
        message_id: resolved.existing.id,
        status: resolved.existing.status,
      };
    }

    const accessToken =
      this.decryptSecret(resolved.cfg?.access_token_ciphertext) ||
      process.env.WHATSAPP_ACCESS_TOKEN?.trim() ||
      '';
    const phoneNumberId =
      resolved.cfg?.phone_number_id?.trim() || process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
    const apiVersion =
      resolved.cfg?.api_version?.trim() || process.env.WHATSAPP_API_VERSION?.trim() || 'v21.0';
    const isEnabled = resolved.cfg ? Boolean(resolved.cfg.is_enabled) : Boolean(accessToken && phoneNumberId);

    const defaultTpl = DEFAULT_WHATSAPP_TEMPLATES.find((t) => t.template_key === params.templateKey);
    const tplName = resolved.tpl?.meta_template_name || defaultTpl?.meta_template_name || params.templateKey;
    const tplLang = resolved.tpl?.language_code || 'en';
    const tplApproved = resolved.tpl
      ? resolved.tpl.approval_status === 'approved' && resolved.tpl.is_active
      : false;
    const varOrder =
      (Array.isArray(resolved.tpl?.variable_order) && resolved.tpl.variable_order.length > 0
        ? resolved.tpl.variable_order
        : defaultTpl?.variable_order) || [];

    const recordFailure = async (errorCode: string, errorMessage: string) => {
      const ins = await this.runWithTenant(tenantId, (client) =>
        client.query(
          `INSERT INTO whatsapp_messages (
             tenant_id, agreement_id, recipient_id, template_key, recipient_phone_e164,
             idempotency_key, status, attempt_count, error_code, error_message, failed_at
           )
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, 'failed', 1, $7, $8, NOW())
           RETURNING id, status`,
          [
            tenantId,
            params.agreementId || null,
            params.recipientId || null,
            params.templateKey,
            phoneE164,
            params.idempotencyKey || null,
            errorCode,
            errorMessage.slice(0, 500),
          ],
        ),
      );
      return {
        delivered: false,
        message_id: ins.rows[0]?.id,
        status: 'failed',
        error_code: errorCode,
        error_message: errorMessage,
        fallback_recommended: resolved.cfg?.fallback_to_email !== false,
      };
    };

    if (!isEnabled || !accessToken || !phoneNumberId) {
      return recordFailure(
        'META_NOT_CONFIGURED',
        'Meta WhatsApp Cloud API credentials or Phone Number ID are not configured/enabled.',
      );
    }

    if (!tplApproved) {
      return recordFailure(
        'TEMPLATE_NOT_APPROVED',
        `WhatsApp template "${tplName}" is not marked approved in GSIGN.`,
      );
    }

    const bodyParameters = this.renderTemplateParameters(varOrder, params.variables);

    try {
      const response = await fetch(
        `https://graph.facebook.com/${encodeURIComponent(apiVersion)}/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: phoneE164.replace(/^\+/, ''),
            type: 'template',
            template: {
              name: tplName,
              language: { code: tplLang },
              components:
                bodyParameters.length > 0
                  ? [{ type: 'body', parameters: bodyParameters }]
                  : undefined,
            },
          }),
        },
      );

      const data: any = await response.json().catch(() => ({}));
      if (!response.ok || !data?.messages?.[0]?.id) {
        const errMsg = data?.error?.message || `Meta Cloud API HTTP ${response.status}`;
        const errCode = String(data?.error?.code || response.status);
        return recordFailure(errCode, errMsg);
      }

      const metaMessageId = String(data.messages[0].id);
      const ins = await this.runWithTenant(tenantId, (client) =>
        client.query(
          `INSERT INTO whatsapp_messages (
             tenant_id, agreement_id, recipient_id, template_key, recipient_phone_e164,
             meta_message_id, idempotency_key, status, attempt_count, sent_at
           )
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, 'sent', 1, NOW())
           RETURNING id, status, meta_message_id, sent_at`,
          [
            tenantId,
            params.agreementId || null,
            params.recipientId || null,
            params.templateKey,
            phoneE164,
            metaMessageId,
            params.idempotencyKey || null,
          ],
        ),
      );

      return {
        delivered: true,
        message_id: ins.rows[0].id,
        meta_message_id: metaMessageId,
        status: 'sent',
      };
    } catch (err: any) {
      return recordFailure('PROVIDER_NETWORK_ERROR', err?.message || 'Network error calling Meta Cloud API');
    }
  }

  async sendTestNotification(tenantId: string, recipientPhone: string) {
    const phoneE164 = this.normalizePhoneE164(recipientPhone);
    const secureSigningLink = `https://www.gsign.in/?sample_sign_token=${crypto.randomBytes(16).toString('hex')}`;
    const dispatch = await this.sendTemplateMessage(tenantId, {
      templateKey: 'agreement_invitation',
      recipientPhone: phoneE164,
      variables: {
        recipient_name: 'Test Recipient',
        company_name: 'GSIGN Workspace',
        agreement_title: 'Sample Agreement',
        signing_url: secureSigningLink,
      },
      idempotencyKey: `test:${tenantId}:${Date.now()}`,
    });

    return {
      success: dispatch.delivered,
      ...dispatch,
      recipient: phoneE164,
      message_preview: `GSIGN: You have an agreement ready for signature. Access your secure signing portal here: ${secureSigningLink} (Expires in 24 hours). Never share this link.`,
      dispatched_at: new Date().toISOString(),
    };
  }

  async listMessages(tenantId: string, agreementId?: string) {
    return this.runWithTenant(tenantId, async (client) => {
      const params: any[] = [tenantId];
      let where = 'wm.tenant_id = $1::uuid';
      if (agreementId) {
        params.push(agreementId);
        where += ' AND wm.agreement_id = $2::uuid';
      }
      const res = await client.query(
        `SELECT wm.id, wm.agreement_id, wm.recipient_id, wm.template_key,
                wm.recipient_phone_e164, wm.meta_message_id, wm.status,
                wm.attempt_count, wm.error_code, wm.error_message,
                wm.sent_at, wm.delivered_at, wm.read_at, wm.failed_at, wm.created_at
         FROM whatsapp_messages wm
         WHERE ${where}
         ORDER BY wm.created_at DESC
         LIMIT 100`,
        params,
      );
      return res.rows;
    });
  }

  async retryMessage(tenantId: string, messageId: string) {
    const existing = await this.runWithTenant(tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM whatsapp_messages WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        [messageId, tenantId],
      );
      return res.rows[0] || null;
    });

    if (!existing) {
      throw new NotFoundException('WhatsApp message record not found.');
    }
    if (existing.status !== 'failed') {
      throw new BadRequestException('Only failed WhatsApp messages can be retried.');
    }

    return this.sendTemplateMessage(tenantId, {
      templateKey: existing.template_key,
      recipientPhone: existing.recipient_phone_e164,
      variables: {
        recipient_name: 'Recipient',
        company_name: 'GSIGN',
        agreement_title: 'Agreement',
        signing_url: 'https://www.gsign.in',
      },
      agreementId: existing.agreement_id,
      recipientId: existing.recipient_id,
      idempotencyKey: `retry:${existing.id}:${Date.now()}`,
    });
  }

  async verifyWebhookChallenge(mode?: string, token?: string, challenge?: string): Promise<string> {
    if (mode !== 'subscribe' || !token) {
      throw new ForbiddenException('Invalid Meta webhook subscription challenge.');
    }
    const envToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim();
    if (envToken && envToken === token) {
      return challenge || 'OK';
    }
    if (typeof this.db.executeAsSuperAdmin === 'function') {
      const match = await this.db.executeAsSuperAdmin(async (client) => {
        const res = await client.query(
          `SELECT tenant_id FROM whatsapp_configs WHERE webhook_verify_token = $1 LIMIT 1`,
          [token],
        );
        return res.rows.length > 0;
      });
      if (match) return challenge || 'OK';
    }
    throw new ForbiddenException('Invalid webhook verify token.');
  }

  verifyWebhookSignature(rawBody: Buffer | string, signatureHeader?: string, appSecretOverride?: string): boolean {
    const secret = appSecretOverride || process.env.WHATSAPP_APP_SECRET?.trim();
    if (!secret) {
      throw new UnauthorizedException('WHATSAPP_APP_SECRET is not configured for webhook verification.');
    }
    if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
      throw new UnauthorizedException('Missing or malformed X-Hub-Signature-256 header.');
    }
    const expected = `sha256=${crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex')}`;
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureHeader.trim(), 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid Meta webhook signature.');
    }
    return true;
  }

  async processWebhookPayload(payload: any) {
    const entries = Array.isArray(payload?.entry) ? payload.entry : [];
    let updatedCount = 0;
    let inboundCount = 0;
    let duplicateCount = 0;

    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change?.value || {};
        const phoneNumberId = value?.metadata?.phone_number_id || null;
        const statuses = Array.isArray(value?.statuses) ? value.statuses : [];
        const inboundMessages = Array.isArray(value?.messages) ? value.messages : [];

        for (const msg of inboundMessages) {
          const msgId = String(msg?.id || '').trim();
          const fromPhone = String(msg?.from || '').trim();
          const msgType = String(msg?.type || 'text').trim();
          if (!msgId) continue;

          const inboundEventId = `inbound:${msgId}`;
          await this.db.executeAsSuperAdmin(async (client) => {
            const dedupRes = await client.query(
              `INSERT INTO whatsapp_webhook_events (event_id, event_type, phone_number_id)
               VALUES ($1, $2, $3)
               ON CONFLICT (event_id) DO NOTHING
               RETURNING id`,
              [inboundEventId, `message.inbound.${msgType}`, phoneNumberId],
            );
            if (dedupRes.rows.length === 0) {
              duplicateCount += 1;
              return;
            }
            if (phoneNumberId) {
              const cfgRes = await client.query(
                `SELECT tenant_id FROM whatsapp_configs WHERE phone_number_id = $1 LIMIT 1`,
                [phoneNumberId],
              );
              if (cfgRes.rows.length > 0) {
                await client.query(
                  `INSERT INTO audit_logs (tenant_id, actor_email, actor_role, action, target_type, target_id, metadata)
                   VALUES ($1::uuid, $2, 'WhatsAppWebhook', 'WHATSAPP_INBOUND_MESSAGE', 'whatsapp', $3, $4::jsonb)`,
                  [
                    cfgRes.rows[0].tenant_id,
                    fromPhone || 'whatsapp-user',
                    msgId,
                    JSON.stringify({ type: msgType, from: fromPhone, body: msg?.text?.body?.slice(0, 200) || null }),
                  ],
                );
              }
            }
            inboundCount += 1;
          });
        }

        for (const st of statuses) {
          const metaMsgId = String(st?.id || '').trim();
          const statusVal = String(st?.status || '').trim().toLowerCase();
          const eventId = `status:${metaMsgId}:${statusVal}:${st?.timestamp || ''}`;

          if (!metaMsgId || !['sent', 'delivered', 'read', 'failed'].includes(statusVal)) {
            continue;
          }

          await this.db.executeAsSuperAdmin(async (client) => {
            const dedupRes = await client.query(
              `INSERT INTO whatsapp_webhook_events (event_id, event_type, phone_number_id)
               VALUES ($1, $2, $3)
               ON CONFLICT (event_id) DO NOTHING
               RETURNING id`,
              [eventId, `message.${statusVal}`, phoneNumberId],
            );
            if (dedupRes.rows.length === 0) {
              duplicateCount += 1;
              return;
            }

            const errInfo = Array.isArray(st?.errors) && st.errors[0] ? st.errors[0] : null;
            await client.query(
              `UPDATE whatsapp_messages
               SET status = $2,
                   delivered_at = CASE WHEN $2 = 'delivered' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
                   read_at = CASE WHEN $2 = 'read' THEN COALESCE(read_at, NOW()) ELSE read_at END,
                   failed_at = CASE WHEN $2 = 'failed' THEN COALESCE(failed_at, NOW()) ELSE failed_at END,
                   error_code = COALESCE($3, error_code),
                   error_message = COALESCE($4, error_message),
                   updated_at = NOW()
               WHERE meta_message_id = $1`,
              [
                metaMsgId,
                statusVal,
                errInfo?.code ? String(errInfo.code) : null,
                errInfo?.title || errInfo?.message || null,
              ],
            );
            updatedCount += 1;
          });
        }
      }
    }

    return {
      processed: true,
      updated: updatedCount,
      inbound_received: inboundCount,
      duplicates_ignored: duplicateCount,
    };
  }
}
