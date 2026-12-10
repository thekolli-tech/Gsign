import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import * as dns from 'dns';
import * as https from 'https';
import { DatabaseService } from '../database/database.service';
import { assertWebhookDestinationSafe } from './ssrf-guard';
import {
  ALLOWED_SUBSCRIBABLE_EVENTS,
  WEBHOOK_EVENT_CATALOG,
  WebhookEventType,
} from './webhooks.types';

const SENSITIVE_FIELD_RE = /(otp|token|secret|password|authorization|signing_url|raw_text|content|pdf_base64|file_base64|private_key)/i;
const RETRY_BACKOFF_SECONDS = [60, 300, 1800, 7200, 21600];

export interface CreateWebhookEndpointDto {
  url: string;
  description?: string;
  subscribed_events: string[];
  is_enabled?: boolean;
}

export interface UpdateWebhookEndpointDto {
  url?: string;
  description?: string;
  subscribed_events?: string[];
  is_enabled?: boolean;
}

export function sanitizeWebhookData(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input || {})) {
    if (SENSITIVE_FIELD_RE.test(key)) continue;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      out[key] = sanitizeWebhookData(val as Record<string, unknown>);
    } else {
      out[key] = val;
    }
  }
  return out;
}

export function computeWebhookSignature(secret: string, timestamp: number, rawBody: string): string {
  const mac = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`, 'utf8')
    .digest('hex');
  return `t=${timestamp},v1=${mac}`;
}

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);
  private readonly lookupFn: typeof dns.promises.lookup;
  private readonly fetchOverride?: typeof fetch;

  constructor(
    @Optional() private readonly db?: DatabaseService,
    @Optional() lookupOverride?: typeof dns.promises.lookup,
    @Optional() fetchOverride?: typeof fetch,
  ) {
    this.lookupFn = lookupOverride ?? dns.promises.lookup;
    this.fetchOverride = fetchOverride;
  }

  private getEncryptionKey(): Buffer {
    const candidates = [
      process.env.WEBHOOK_ENCRYPTION_KEY,
      process.env.NOTIFICATION_ENCRYPTION_KEY,
      process.env.MFA_ENCRYPTION_KEY,
    ];
    for (const raw of candidates) {
      const trimmed = raw?.trim();
      if (!trimmed) continue;
      if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
        return Buffer.from(trimmed, 'hex');
      }
      const b64 = Buffer.from(trimmed, 'base64');
      if (b64.length === 32) {
        return b64;
      }
    }
    throw new ServiceUnavailableException(
      'Webhook secret encryption key is not configured on the server.',
    );
  }

  private encryptSecret(secret: string): string {
    const key = this.getEncryptionKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
  }

  private decryptSecret(ciphertext: string): string {
    const key = this.getEncryptionKey();
    const parts = (ciphertext || '').split('.');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted webhook secret format.');
    }
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const data = Buffer.from(parts[2], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  }

  private generateSigningSecret(): { secret: string; prefix: string } {
    const secret = `whsec_${crypto.randomBytes(24).toString('base64url')}`;
    return {
      secret,
      prefix: `${secret.slice(0, 12)}...`,
    };
  }

  private normalizeSubscribedEvents(events: string[]): string[] {
    if (!Array.isArray(events) || events.length === 0) {
      throw new BadRequestException('Select at least one webhook event type.');
    }
    const unique = Array.from(new Set(events.map((e) => String(e || '').trim()).filter(Boolean)));
    const invalid = unique.filter((e) => e !== '*' && !ALLOWED_SUBSCRIBABLE_EVENTS.has(e));
    if (invalid.length > 0) {
      throw new BadRequestException(`Unsupported webhook event type(s): ${invalid.join(', ')}`);
    }
    return unique;
  }

  getEventCatalogAndDocs() {
    return {
      events: WEBHOOK_EVENT_CATALOG,
      signature_header: 'X-GSIGN-Signature',
      timestamp_header: 'X-GSIGN-Timestamp',
      delivery_id_header: 'X-GSIGN-Delivery',
      event_header: 'X-GSIGN-Event',
      verification_guide: {
        algorithm: 'HMAC-SHA256',
        signed_payload_format: '{timestamp}.{raw_request_body}',
        header_format: 't={unix_seconds},v1={hex_hmac_sha256}',
        replay_tolerance_seconds: 300,
        nodejs_example: [
          "import crypto from 'crypto';",
          '',
          'export function verifyGsignWebhook(rawBody, signatureHeader, secret) {',
          "  const parts = Object.fromEntries(signatureHeader.split(',').map((p) => p.split('=')));",
          '  const timestamp = Number(parts.t);',
          '  if (!timestamp || Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300) {',
          "    throw new Error('Webhook timestamp outside 5-minute replay window');",
          '  }',
          "  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');",
          '  const valid = crypto.timingSafeEqual(Buffer.from(parts.v1 || "", "hex"), Buffer.from(expected, "hex"));',
          "  if (!valid) throw new Error('Invalid GSIGN webhook signature');",
          '}',
        ].join('\n'),
      },
    };
  }

  async listEndpoints(tenantId: string) {
    if (!this.db) return [];
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT id, tenant_id, url, description, subscribed_events, secret_prefix,
                is_enabled, last_delivery_at, last_delivery_status, consecutive_failures,
                created_at, updated_at
         FROM webhook_endpoints
         WHERE tenant_id = $1::uuid
         ORDER BY created_at DESC
         LIMIT 100`,
        [tenantId],
      );
      return res.rows;
    });
  }

  async createEndpoint(tenantId: string, userId: string | null, dto: CreateWebhookEndpointDto) {
    if (!this.db) throw new ServiceUnavailableException('Database unavailable.');
    await assertWebhookDestinationSafe(dto.url, this.lookupFn);
    const events = this.normalizeSubscribedEvents(dto.subscribed_events);
    const { secret, prefix } = this.generateSigningSecret();
    const ciphertext = this.encryptSecret(secret);

    const row = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO webhook_endpoints (
           tenant_id, url, description, subscribed_events, secret_ciphertext,
           secret_prefix, is_enabled, created_by
         ) VALUES ($1::uuid, $2, $3, $4::text[], $5, $6, $7, $8)
         RETURNING id, tenant_id, url, description, subscribed_events, secret_prefix,
                   is_enabled, last_delivery_at, last_delivery_status, consecutive_failures,
                   created_at, updated_at`,
        [
          tenantId,
          dto.url.trim(),
          dto.description?.trim() || null,
          events,
          ciphertext,
          prefix,
          dto.is_enabled !== false,
          userId || null,
        ],
      );
      return res.rows[0];
    });

    // Return plaintext signing_secret ONCE at creation time
    return {
      ...row,
      signing_secret: secret,
    };
  }

  async updateEndpoint(tenantId: string, endpointId: string, dto: UpdateWebhookEndpointDto) {
    if (!this.db) throw new ServiceUnavailableException('Database unavailable.');
    if (dto.url !== undefined) {
      await assertWebhookDestinationSafe(dto.url, this.lookupFn);
    }
    const normalizedEvents =
      dto.subscribed_events !== undefined
        ? this.normalizeSubscribedEvents(dto.subscribed_events)
        : undefined;

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT id, url, description, subscribed_events, is_enabled
         FROM webhook_endpoints
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         LIMIT 1`,
        [endpointId, tenantId],
      );
      if (existingRes.rows.length === 0) {
        throw new NotFoundException('Webhook endpoint not found.');
      }
      const existing = existingRes.rows[0];
      const nextUrl = dto.url !== undefined ? dto.url.trim() : existing.url;
      const nextDesc = dto.description !== undefined ? (dto.description.trim() || null) : existing.description;
      const nextEvents = normalizedEvents !== undefined ? normalizedEvents : existing.subscribed_events;
      const nextEnabled = dto.is_enabled !== undefined ? Boolean(dto.is_enabled) : existing.is_enabled;

      const res = await client.query(
        `UPDATE webhook_endpoints
         SET url = $3,
             description = $4,
             subscribed_events = $5::text[],
             is_enabled = $6,
             updated_at = NOW()
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         RETURNING id, tenant_id, url, description, subscribed_events, secret_prefix,
                   is_enabled, last_delivery_at, last_delivery_status, consecutive_failures,
                   created_at, updated_at`,
        [endpointId, tenantId, nextUrl, nextDesc, nextEvents, nextEnabled],
      );
      return res.rows[0];
    });
  }

  async deleteEndpoint(tenantId: string, endpointId: string) {
    if (!this.db) throw new ServiceUnavailableException('Database unavailable.');
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `DELETE FROM webhook_endpoints
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         RETURNING id`,
        [endpointId, tenantId],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Webhook endpoint not found.');
      }
      return { success: true, deleted_id: endpointId };
    });
  }

  async rotateSecret(tenantId: string, endpointId: string) {
    if (!this.db) throw new ServiceUnavailableException('Database unavailable.');
    const { secret, prefix } = this.generateSigningSecret();
    const ciphertext = this.encryptSecret(secret);

    const row = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE webhook_endpoints
         SET secret_ciphertext = $3, secret_prefix = $4, updated_at = NOW()
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         RETURNING id, tenant_id, url, description, subscribed_events, secret_prefix,
                   is_enabled, updated_at`,
        [endpointId, tenantId, ciphertext, prefix],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Webhook endpoint not found.');
      }
      return res.rows[0];
    });

    return {
      ...row,
      signing_secret: secret,
    };
  }

  async emitEvent(
    tenantId: string,
    eventType: WebhookEventType,
    data: Record<string, unknown>,
    idempotencyKey?: string,
  ): Promise<{ queued: number; delivered: number; failed: number }> {
    if (!this.db || !tenantId) {
      return { queued: 0, delivered: 0, failed: 0 };
    }

    const sanitizedData = sanitizeWebhookData(data);
    const occurredAt = new Date().toISOString();

    const createdDeliveries = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const epRes = await client.query(
        `SELECT id, url, secret_ciphertext
         FROM webhook_endpoints
         WHERE tenant_id = $1::uuid
           AND is_enabled = true
           AND ($2 = ANY(subscribed_events) OR '*' = ANY(subscribed_events))`,
        [tenantId, eventType],
      );
      if (epRes.rows.length === 0) {
        return [];
      }

      const endpointIds: string[] = [];
      const eventIds: string[] = [];
      const payloads: string[] = [];
      const endpointById = new Map<string, any>();

      for (const ep of epRes.rows) {
        const eventId = `evt_${crypto.randomBytes(12).toString('hex')}`;
        const envelope = {
          id: eventId,
          type: eventType,
          occurred_at: occurredAt,
          tenant_id: tenantId,
          data: sanitizedData,
        };
        endpointIds.push(ep.id);
        eventIds.push(eventId);
        payloads.push(JSON.stringify(envelope));
        endpointById.set(ep.id, ep);
      }

      const insRes = await client.query(
        `INSERT INTO webhook_deliveries (
           tenant_id, endpoint_id, event_id, event_type, idempotency_key,
           payload_json, status, attempt_count, max_attempts
         )
         SELECT $1::uuid, u.endpoint_id, u.event_id, $2, $3, u.payload_json::jsonb, 'pending', 0, 5
         FROM UNNEST($4::uuid[], $5::text[], $6::text[]) AS u(endpoint_id, event_id, payload_json)
         ON CONFLICT (endpoint_id, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
         RETURNING id, tenant_id, endpoint_id, event_id, event_type, payload_json, attempt_count, max_attempts`,
        [tenantId, eventType, idempotencyKey || null, endpointIds, eventIds, payloads],
      );

      return insRes.rows.map((row) => {
        const ep = endpointById.get(row.endpoint_id);
        return {
          ...row,
          url: ep?.url,
          secret_ciphertext: ep?.secret_ciphertext,
        };
      });
    });

    let delivered = 0;
    let failed = 0;
    for (const d of createdDeliveries) {
      const ok = await this.attemptDelivery(d);
      if (ok) delivered += 1;
      else failed += 1;
    }

    return { queued: createdDeliveries.length, delivered, failed };
  }

  async sendTestWebhook(tenantId: string, endpointId: string) {
    if (!this.db) throw new ServiceUnavailableException('Database unavailable.');
    const ep = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const epRes = await client.query(
        `SELECT id, url, secret_ciphertext, is_enabled
         FROM webhook_endpoints
         WHERE id = $1::uuid AND tenant_id = $2::uuid
         LIMIT 1`,
        [endpointId, tenantId],
      );
      if (epRes.rows.length === 0) {
        throw new NotFoundException('Webhook endpoint not found.');
      }
      return epRes.rows[0];
    });

    await assertWebhookDestinationSafe(ep.url, this.lookupFn);

    const eventId = `evt_test_${crypto.randomBytes(10).toString('hex')}`;
    const envelope = {
      id: eventId,
      type: 'webhook.test',
      occurred_at: new Date().toISOString(),
      tenant_id: tenantId,
      data: {
        message: 'GSIGN outbound webhook connectivity and HMAC signature verification test.',
        endpoint_id: endpointId,
      },
    };

    const row = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const ins = await client.query(
        `INSERT INTO webhook_deliveries (
           tenant_id, endpoint_id, event_id, event_type, payload_json, status, attempt_count, max_attempts
         ) VALUES ($1::uuid, $2::uuid, $3, 'webhook.test', $4::jsonb, 'pending', 0, 1)
         RETURNING id, tenant_id, endpoint_id, event_id, event_type, payload_json, attempt_count, max_attempts`,
        [tenantId, endpointId, eventId, JSON.stringify(envelope)],
      );
      return ins.rows[0];
    });

    await this.attemptDelivery({
      ...row,
      url: ep.url,
      secret_ciphertext: ep.secret_ciphertext,
    });

    return this.getDelivery(tenantId, row.id);
  }

  async listDeliveries(
    tenantId: string,
    filters?: { endpoint_id?: string; status?: string; event_type?: string; limit?: number },
  ) {
    if (!this.db) return [];
    const limit = Math.min(100, Math.max(1, Number(filters?.limit) || 40));
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const clauses = ['d.tenant_id = $1::uuid'];
      const params: any[] = [tenantId];
      if (filters?.endpoint_id) {
        params.push(filters.endpoint_id);
        clauses.push(`d.endpoint_id = $${params.length}::uuid`);
      }
      if (filters?.status) {
        params.push(filters.status);
        clauses.push(`d.status = $${params.length}`);
      }
      if (filters?.event_type) {
        params.push(filters.event_type);
        clauses.push(`d.event_type = $${params.length}`);
      }
      params.push(limit);
      const res = await client.query(
        `SELECT d.id, d.endpoint_id, e.url AS endpoint_url, d.event_id, d.event_type,
                d.status, d.attempt_count, d.max_attempts, d.next_retry_at, d.delivered_at,
                d.last_attempt_at, d.http_status, d.response_duration_ms,
                d.failure_reason, d.created_at
         FROM webhook_deliveries d
         JOIN webhook_endpoints e ON e.id = d.endpoint_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY d.created_at DESC
         LIMIT $${params.length}`,
        params,
      );
      return res.rows;
    });
  }

  async getDelivery(tenantId: string, deliveryId: string) {
    if (!this.db) throw new NotFoundException('Delivery not found.');
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT d.id, d.tenant_id, d.endpoint_id, e.url AS endpoint_url,
                d.event_id, d.event_type, d.payload_json, d.status,
                d.attempt_count, d.max_attempts, d.next_retry_at, d.delivered_at,
                d.last_attempt_at, d.http_status, d.response_duration_ms,
                d.failure_reason, d.response_excerpt, d.created_at, d.updated_at
         FROM webhook_deliveries d
         JOIN webhook_endpoints e ON e.id = d.endpoint_id
         WHERE d.id = $1::uuid AND d.tenant_id = $2::uuid
         LIMIT 1`,
        [deliveryId, tenantId],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Webhook delivery not found.');
      }
      return res.rows[0];
    });
  }

  async retryDelivery(tenantId: string, deliveryId: string) {
    if (!this.db) throw new ServiceUnavailableException('Database unavailable.');
    const target = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT d.id, d.tenant_id, d.endpoint_id, d.event_id, d.event_type, d.payload_json,
                d.status, d.attempt_count, d.max_attempts, e.url, e.secret_ciphertext, e.is_enabled
         FROM webhook_deliveries d
         JOIN webhook_endpoints e ON e.id = d.endpoint_id
         WHERE d.id = $1::uuid AND d.tenant_id = $2::uuid
         LIMIT 1`,
        [deliveryId, tenantId],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Webhook delivery not found.');
      }
      const row = res.rows[0];
      if (row.status === 'delivered') {
        throw new BadRequestException('This webhook delivery has already succeeded.');
      }
      if (!row.is_enabled) {
        throw new BadRequestException('Enable the webhook endpoint before retrying delivery.');
      }
      await client.query(
        `UPDATE webhook_deliveries
         SET status = 'pending', next_retry_at = NULL, max_attempts = GREATEST(max_attempts, attempt_count + 1), updated_at = NOW()
         WHERE id = $1::uuid AND tenant_id = $2::uuid`,
        [deliveryId, tenantId],
      );
      return row;
    });

    await this.attemptDelivery({
      ...target,
      max_attempts: Math.max(Number(target.max_attempts || 5), Number(target.attempt_count || 0) + 1),
    });

    return this.getDelivery(tenantId, deliveryId);
  }

  async processRetryableDeliveries(limit = 20): Promise<{ processed: number; delivered: number; failed: number }> {
    if (!this.db) return { processed: 0, delivered: 0, failed: 0 };
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));

    const items = await this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `WITH claimed AS (
           SELECT d.id
           FROM webhook_deliveries d
           JOIN webhook_endpoints e ON e.id = d.endpoint_id
           WHERE d.delivered_at IS NULL
             AND e.is_enabled = true
             AND (
               (
                 d.status IN ('pending', 'failed')
                 AND d.attempt_count < d.max_attempts
                 AND (d.next_retry_at IS NULL OR d.next_retry_at <= NOW())
               )
               OR (
                 d.status = 'processing'
                 AND d.updated_at < NOW() - INTERVAL '5 minutes'
                 AND d.attempt_count < d.max_attempts
               )
             )
           ORDER BY d.next_retry_at ASC NULLS FIRST, d.created_at ASC
           LIMIT $1
           FOR UPDATE OF d SKIP LOCKED
         )
         UPDATE webhook_deliveries d
         SET status = 'processing',
             attempt_count = d.attempt_count + 1,
             last_attempt_at = NOW(),
             updated_at = NOW()
         FROM claimed, webhook_endpoints e
         WHERE d.id = claimed.id AND e.id = d.endpoint_id
         RETURNING d.id, d.tenant_id, d.endpoint_id, d.event_id, d.event_type, d.payload_json,
                   d.attempt_count, d.max_attempts, e.url, e.secret_ciphertext`,
        [safeLimit],
      );
      return res.rows;
    });

    let delivered = 0;
    let failed = 0;
    for (const item of items) {
      const ok = await this.executeHttpDelivery(item);
      if (ok) delivered += 1;
      else failed += 1;
    }

    return { processed: items.length, delivered, failed };
  }

  private async attemptDelivery(item: any): Promise<boolean> {
    if (!this.db) return false;
    const claimed = await this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `UPDATE webhook_deliveries
         SET status = 'processing',
             attempt_count = attempt_count + 1,
             last_attempt_at = NOW(),
             updated_at = NOW()
         WHERE id = $1::uuid
           AND status IN ('pending', 'failed')
           AND delivered_at IS NULL
         RETURNING id, tenant_id, endpoint_id, event_id, event_type, payload_json, attempt_count, max_attempts`,
        [item.id],
      );
      return res.rows[0] || null;
    });

    if (!claimed) {
      return false;
    }

    return this.executeHttpDelivery({
      ...item,
      ...claimed,
    });
  }

  private async executeHttpDelivery(item: any): Promise<boolean> {
    const start = Date.now();
    let httpStatus: number | null = null;
    let failureReason: string | null = null;
    let responseExcerpt: string | null = null;
    let succeeded = false;

    try {
      // Revalidate destination at delivery time and pin resolved public IP to prevent DNS rebinding
      const destination = await assertWebhookDestinationSafe(item.url, this.lookupFn);

      const secret = this.decryptSecret(item.secret_ciphertext);
      const rawBody = JSON.stringify(item.payload_json || {});
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = computeWebhookSignature(secret, timestamp, rawBody);
      const headers = {
        'Content-Type': 'application/json',
        'User-Agent': 'GSIGN-Webhooks/1.0',
        'X-GSIGN-Event': String(item.event_type),
        'X-GSIGN-Delivery': String(item.event_id),
        'X-GSIGN-Timestamp': String(timestamp),
        'X-GSIGN-Signature': signature,
      };

      const deliveryResp = this.fetchOverride
        ? await (async () => {
            const r = await this.fetchOverride!(item.url, {
              method: 'POST',
              redirect: 'manual',
              headers,
              body: rawBody,
              signal:
                typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
                  ? AbortSignal.timeout(10_000)
                  : undefined,
            });
            return { status: r.status, text: await r.text().catch(() => '') };
          })()
        : await this.postWithPinnedIp(destination.url, destination.address, destination.family, headers, rawBody);

      httpStatus = deliveryResp.status;
      responseExcerpt = deliveryResp.text ? deliveryResp.text.slice(0, 400) : null;

      if (httpStatus >= 200 && httpStatus < 300) {
        succeeded = true;
      } else if (httpStatus >= 300 && httpStatus < 400) {
        failureReason = `HTTP ${httpStatus} redirect rejected for security.`;
      } else {
        failureReason = `Endpoint responded with HTTP ${httpStatus}.`;
      }
    } catch (err: any) {
      failureReason = err?.message
        ? String(err.message).slice(0, 450)
        : 'Webhook delivery failed.';
    }

    const durationMs = Math.max(0, Date.now() - start);
    const attemptCount = Number(item.attempt_count || 1);
    const maxAttempts = Number(item.max_attempts || 5);
    const isRetryableHttp =
      httpStatus === null || httpStatus === 408 || httpStatus === 429 || httpStatus >= 500;
    const shouldScheduleRetry = !succeeded && isRetryableHttp && attemptCount < maxAttempts;
    const backoffSeconds =
      RETRY_BACKOFF_SECONDS[Math.min(attemptCount - 1, RETRY_BACKOFF_SECONDS.length - 1)] || 21600;
    const nextRetryAt = shouldScheduleRetry
      ? new Date(Date.now() + backoffSeconds * 1000).toISOString()
      : null;

    if (this.db) {
      await this.db.executeAsSuperAdmin(async (client) => {
        await client.query(
          `UPDATE webhook_deliveries
           SET status = $2::varchar,
               delivered_at = CASE WHEN $2::varchar = 'delivered' THEN NOW() ELSE delivered_at END,
               http_status = $3,
               response_duration_ms = $4,
               failure_reason = $5,
               response_excerpt = $6,
               next_retry_at = $7::timestamptz,
               updated_at = NOW()
           WHERE id = $1::uuid`,
          [
            item.id,
            succeeded ? 'delivered' : 'failed',
            httpStatus,
            durationMs,
            failureReason,
            responseExcerpt,
            nextRetryAt,
          ],
        );

        await client.query(
          `UPDATE webhook_endpoints
           SET last_delivery_at = NOW(),
               last_delivery_status = $2::varchar,
               consecutive_failures = CASE WHEN $2::varchar = 'delivered' THEN 0 ELSE consecutive_failures + 1 END,
               updated_at = NOW()
           WHERE id = $1::uuid`,
          [item.endpoint_id, succeeded ? 'delivered' : 'failed'],
        );
      });
    }

    if (!succeeded) {
      this.logger.warn(
        `Webhook delivery failed (event=${item.event_type}, status=${httpStatus ?? 'ERR'}, attempt=${attemptCount}/${maxAttempts})`,
      );
    }

    return succeeded;
  }

  private postWithPinnedIp(
    parsedUrl: URL,
    pinnedAddress: string,
    pinnedFamily: number,
    headers: Record<string, string>,
    rawBody: string,
  ): Promise<{ status: number; text: string }> {
    return new Promise((resolve, reject) => {
      const req = https.request(
        {
          protocol: 'https:',
          hostname: parsedUrl.hostname,
          port: parsedUrl.port ? Number(parsedUrl.port) : 443,
          path: `${parsedUrl.pathname}${parsedUrl.search}`,
          method: 'POST',
          servername: parsedUrl.hostname,
          headers: {
            ...headers,
            'Content-Length': String(Buffer.byteLength(rawBody, 'utf8')),
          },
          timeout: 10_000,
          lookup: (_host, _opts, cb) => {
            cb(null, pinnedAddress, pinnedFamily);
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          let totalBytes = 0;
          res.on('data', (chunk: Buffer) => {
            if (totalBytes < 4096) {
              chunks.push(chunk);
              totalBytes += chunk.length;
            }
          });
          res.on('end', () => {
            resolve({
              status: res.statusCode || 0,
              text: Buffer.concat(chunks).toString('utf8').slice(0, 1000),
            });
          });
        },
      );
      req.on('timeout', () => {
        req.destroy(new Error('Webhook request timed out after 10000ms.'));
      });
      req.on('error', reject);
      req.write(rawBody);
      req.end();
    });
  }
}
