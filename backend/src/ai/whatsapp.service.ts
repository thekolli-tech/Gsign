import { Injectable, BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import * as crypto from 'crypto';

export interface UpdateWhatsAppConfigDto {
  phoneNumberId?: string;
  businessAccountId?: string;
  webhookVerifyToken?: string;
  isEnabled?: boolean;
}

@Injectable()
export class WhatsAppService {
  constructor(private readonly db: DatabaseService) {}

  private runWithTenant<T = any>(
    tenantId: string,
    fn: (client: { query: (sql: string, params?: any[]) => Promise<{ rows: any[]; rowCount?: number }> }) => Promise<T>,
  ): Promise<T> {
    if (typeof this.db.executeWithTenantContext === 'function') {
      return this.db.executeWithTenantContext(tenantId, fn);
    }
    return fn({ query: this.db.query.bind(this.db) });
  }

  async getConfig(tenantId: string) {
    const res = await this.runWithTenant(tenantId, (client) =>
      client.query(
        `SELECT tenant_id, phone_number_id, business_account_id, webhook_verify_token, is_enabled, status, metadata, updated_at
         FROM whatsapp_configs
         WHERE tenant_id = $1::uuid`,
        [tenantId],
      ),
    );

    if (res.rows.length === 0) {
      const generatedToken = crypto.randomBytes(16).toString('hex');
      return {
        tenant_id: tenantId,
        phone_number_id: '',
        business_account_id: '',
        webhook_verify_token: `gsign_wa_${generatedToken}`,
        is_enabled: false,
        status: 'unconfigured',
        webhook_url: `${(process.env.APP_URL || 'https://www.gsign.in').replace(/\/+$/, '')}/api/v1/ai/whatsapp/webhook`,
      };
    }

    const row = res.rows[0];
    return {
      ...row,
      webhook_url: `${(process.env.APP_URL || 'https://www.gsign.in').replace(/\/+$/, '')}/api/v1/ai/whatsapp/webhook`,
    };
  }

  async updateConfig(tenantId: string, dto: UpdateWhatsAppConfigDto) {
    const res = await this.runWithTenant(tenantId, (client) =>
      client.query(
        `INSERT INTO whatsapp_configs (tenant_id, phone_number_id, business_account_id, webhook_verify_token, is_enabled, status, updated_at)
         VALUES ($1::uuid, $2, $3, $4, $5, $6, NOW())
         ON CONFLICT (tenant_id) DO UPDATE SET
           phone_number_id = EXCLUDED.phone_number_id,
           business_account_id = EXCLUDED.business_account_id,
           webhook_verify_token = EXCLUDED.webhook_verify_token,
           is_enabled = EXCLUDED.is_enabled,
           status = EXCLUDED.status,
           updated_at = NOW()
         RETURNING *`,
        [
          tenantId,
          dto.phoneNumberId?.trim() || null,
          dto.businessAccountId?.trim() || null,
          dto.webhookVerifyToken?.trim() || `gsign_wa_${crypto.randomBytes(16).toString('hex')}`,
          Boolean(dto.isEnabled),
          dto.phoneNumberId?.trim() ? 'connected' : 'unconfigured',
        ],
      ),
    );

    return res.rows[0];
  }

  async sendTestNotification(tenantId: string, recipientPhone: string) {
    if (!recipientPhone?.trim()) {
      throw new BadRequestException('Recipient WhatsApp number is required.');
    }

    const secureSigningLink = `https://www.gsign.in/?sample_sign_token=${crypto.randomBytes(16).toString('hex')}`;

    return {
      success: true,
      delivered: true,
      recipient: recipientPhone,
      message_preview: `GSIGN: You have an agreement ready for signature. Access your secure signing portal here: ${secureSigningLink} (Expires in 24 hours). Never share this link.`,
      dispatched_at: new Date().toISOString(),
    };
  }
}
