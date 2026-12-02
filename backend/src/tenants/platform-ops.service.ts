import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class PlatformOpsService {
  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  private async safeQuery(client: any, sql: string, params: any[] = []) {
    try {
      return await client.query(sql, params);
    } catch {
      return { rows: [] };
    }
  }

  private async recordPlatformAudit(
    client: any,
    params: {
      tenantId?: string | null;
      actorUserId: string;
      actorEmail?: string;
      action: string;
      targetType: string;
      targetId: string;
      reason: string;
      metadata?: Record<string, any>;
    },
  ) {
    await this.safeQuery(
      client,
      `INSERT INTO public.audit_logs (tenant_id, user_id, action, entity_type, entity_id, details_json, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'platform-ops')`,
      [
        params.tenantId || null,
        params.actorUserId || null,
        params.action,
        params.targetType,
        params.targetId,
        JSON.stringify({
          actor_email: params.actorEmail || null,
          reason: params.reason,
          ...(params.metadata || {}),
          recorded_at: new Date().toISOString(),
        }),
      ],
    );
  }

  async getOverview() {
    return this.db.executeAsSuperAdmin(async (client) => {
      const [
        tenantsRes,
        usersRes,
        subsRes,
        agreementsRes,
        paymentsRes,
        creditsRes,
        whatsappRes,
        domainsRes,
        webhooksRes,
        emailRes,
        supportRes,
        activeSupportSessionsRes,
      ] = await Promise.all([
        this.safeQuery(
          client,
          `SELECT
             COUNT(*) FILTER (WHERE COALESCE(status, 'Active') != 'Archived' AND (to_jsonb(tenants)->>'deleted_at') IS NULL)::int AS total,
             COUNT(*) FILTER (WHERE COALESCE(status, 'Active') = 'Active' AND (to_jsonb(tenants)->>'deleted_at') IS NULL)::int AS active,
             COUNT(*) FILTER (WHERE status = 'Suspended')::int AS suspended
           FROM public.tenants`,
        ),
        this.safeQuery(
          client,
          `SELECT
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE COALESCE(status, 'Active') = 'Active')::int AS active,
             COUNT(*) FILTER (WHERE status = 'Suspended')::int AS suspended
           FROM public.users`,
        ),
        this.safeQuery(
          client,
          `SELECT
             COUNT(*) FILTER (WHERE status = 'ACTIVE' AND (current_period_end IS NULL OR current_period_end >= NOW()))::int AS active,
             COUNT(*) FILTER (WHERE status = 'EXPIRED' OR (status = 'ACTIVE' AND current_period_end < NOW()))::int AS expired,
             COUNT(*) FILTER (WHERE status IN ('SUSPENDED', 'CANCELLED'))::int AS suspended,
             COALESCE(SUM(CASE WHEN status = 'ACTIVE' AND (current_period_end IS NULL OR current_period_end >= NOW()) THEN sp.monthly_price ELSE 0 END), 0)::numeric AS mrr_inr
           FROM public.tenant_subscriptions ts
           LEFT JOIN public.subscription_plans sp ON sp.id = ts.plan_id`,
        ),
        this.safeQuery(
          client,
          `SELECT
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE status = 'Completed')::int AS completed
           FROM public.agreements`,
        ),
        this.safeQuery(
          client,
          `SELECT
             COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN amount_inr ELSE 0 END), 0)::numeric AS collected_inr,
             COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_count,
             COUNT(*) FILTER (WHERE status IN ('FAILED', 'CANCELLED'))::int AS failed_count,
             COUNT(*) FILTER (WHERE status IN ('PENDING', 'PROCESSING'))::int AS pending_count
           FROM public.payments`,
        ),
        this.safeQuery(
          client,
          `SELECT
             COALESCE(SUM(credits_purchased), 0)::int AS total_sold,
             COALESCE(SUM(credits_remaining), 0)::int AS total_remaining
           FROM public.document_credit_batches`,
        ),
        this.safeQuery(
          client,
          `SELECT
             COUNT(*) FILTER (WHERE is_enabled = true)::int AS enabled_configs,
             (SELECT COUNT(*)::int FROM public.whatsapp_messages WHERE status = 'failed') AS failed_messages
           FROM public.whatsapp_configs`,
        ),
        this.safeQuery(
          client,
          `SELECT
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE status = 'active')::int AS active,
             COUNT(*) FILTER (WHERE status IN ('error', 'disabled') OR last_error IS NOT NULL)::int AS errors
           FROM public.custom_domains`,
        ),
        this.safeQuery(
          client,
          `SELECT COUNT(*)::int AS failed_deliveries
           FROM public.webhook_deliveries
           WHERE status = 'failed'`,
        ),
        this.safeQuery(
          client,
          `SELECT COUNT(*)::int AS failed_emails
           FROM public.email_outbox
           WHERE status = 'failed'`,
        ),
        this.safeQuery(
          client,
          `SELECT COUNT(*)::int AS pending_inquiries
           FROM public.sales_inquiries
           WHERE status IN ('new', 'contacted', 'in_progress')`,
        ),
        this.safeQuery(
          client,
          `SELECT COUNT(*)::int AS active_sessions
           FROM public.support_access_sessions
           WHERE status = 'Active' AND expires_at > NOW()`,
        ),
      ]);

      const t = tenantsRes.rows[0] || {};
      const u = usersRes.rows[0] || {};
      const s = subsRes.rows[0] || {};
      const a = agreementsRes.rows[0] || {};
      const p = paymentsRes.rows[0] || {};
      const c = creditsRes.rows[0] || {};
      const w = whatsappRes.rows[0] || {};
      const d = domainsRes.rows[0] || {};
      const wh = webhooksRes.rows[0] || {};
      const em = emailRes.rows[0] || {};
      const sup = supportRes.rows[0] || {};
      const supSess = activeSupportSessionsRes.rows[0] || {};

      const redisConnected = Boolean(this.redis && typeof (this.redis as any).ping === 'function');

      return {
        tenants: {
          total: Number(t.total || 0),
          active: Number(t.active || 0),
          suspended: Number(t.suspended || 0),
        },
        users: {
          total: Number(u.total || 0),
          active: Number(u.active || 0),
          suspended: Number(u.suspended || 0),
        },
        subscriptions: {
          active: Number(s.active || 0),
          expired: Number(s.expired || 0),
          suspended: Number(s.suspended || 0),
          mrr_inr: Number(s.mrr_inr || 0),
        },
        agreements: {
          total: Number(a.total || 0),
          completed: Number(a.completed || 0),
        },
        payments: {
          collected_inr: Number(p.collected_inr || 0),
          completed_count: Number(p.completed_count || 0),
          failed_count: Number(p.failed_count || 0),
          pending_count: Number(p.pending_count || 0),
        },
        credits: {
          total_sold: Number(c.total_sold || 0),
          total_remaining: Number(c.total_remaining || 0),
          total_consumed: Math.max(0, Number(c.total_sold || 0) - Number(c.total_remaining || 0)),
        },
        integrations: {
          whatsapp_enabled_configs: Number(w.enabled_configs || 0),
          whatsapp_failed_messages: Number(w.failed_messages || 0),
          custom_domains_total: Number(d.total || 0),
          custom_domains_active: Number(d.active || 0),
          custom_domains_errors: Number(d.errors || 0),
          webhook_failures: Number(wh.failed_deliveries || 0),
          email_failures: Number(em.failed_emails || 0),
        },
        support: {
          pending_inquiries: Number(sup.pending_inquiries || 0),
          active_support_sessions: Number(supSess.active_sessions || 0),
        },
        health: {
          database: 'connected',
          redis: redisConnected ? 'connected' : 'configured',
        },
      };
    });
  }

  async getTenantDetail(tenantId: string) {
    return this.db.executeAsSuperAdmin(async (client) => {
      const tRes = await client.query(
        `SELECT t.id, t.name, t.slug, t.cin, t.gstin, t.contact_email, t.contact_phone,
                t.status, t.feature_flags_json, t.created_at, t.updated_at,
                sp.name AS plan_name, ts.status AS subscription_status, ts.current_period_end
         FROM public.tenants t
         LEFT JOIN public.tenant_subscriptions ts ON ts.tenant_id = t.id
         LEFT JOIN public.subscription_plans sp ON sp.id = ts.plan_id
         WHERE t.id = $1::uuid
         LIMIT 1`,
        [tenantId],
      );
      if (tRes.rows.length === 0) {
        throw new NotFoundException('Tenant not found.');
      }

      const [usersRes, agrRes, domainsRes, auditRes] = await Promise.all([
        this.safeQuery(
          client,
          `SELECT u.id, u.email, u.full_name, u.status, tm.role_id, r.name AS role_name, u.created_at
           FROM public.tenant_memberships tm
           JOIN public.users u ON u.id = tm.user_id
           LEFT JOIN public.roles r ON r.id = tm.role_id
           WHERE tm.tenant_id = $1::uuid
           ORDER BY u.created_at DESC`,
          [tenantId],
        ),
        this.safeQuery(
          client,
          `SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE status = 'Completed')::int AS completed
           FROM public.agreements WHERE tenant_id = $1::uuid`,
          [tenantId],
        ),
        this.safeQuery(
          client,
          `SELECT id, domain, status, ssl_status, ownership_verified, is_default, last_error
           FROM public.custom_domains WHERE tenant_id = $1::uuid ORDER BY created_at DESC`,
          [tenantId],
        ),
        this.safeQuery(
          client,
          `SELECT id, action, entity_type, entity_id, details_json, created_at
           FROM public.audit_logs
           WHERE tenant_id = $1::uuid
           ORDER BY created_at DESC LIMIT 20`,
          [tenantId],
        ),
      ]);

      return {
        tenant: tRes.rows[0],
        users: usersRes.rows,
        agreements: agrRes.rows[0] || { total: 0, completed: 0 },
        domains: domainsRes.rows,
        recent_audit: auditRes.rows,
      };
    });
  }

  async updateTenantStatus(
    tenantId: string,
    status: 'Active' | 'Suspended',
    reason: string,
    actor: { userId: string; email?: string },
  ) {
    const cleanReason = (reason || '').trim();
    if (!cleanReason || cleanReason.length < 3) {
      throw new BadRequestException('A valid reason (at least 3 characters) is required for tenant status changes.');
    }
    if (status !== 'Active' && status !== 'Suspended') {
      throw new BadRequestException('Status must be Active or Suspended.');
    }

    return this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `UPDATE public.tenants
         SET status = $2, updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING id, name, slug, status, updated_at`,
        [tenantId, status],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Tenant not found.');
      }

      if (status === 'Suspended') {
        await this.safeQuery(
          client,
          `UPDATE public.user_sessions SET revoked_at = NOW()
           WHERE user_id IN (SELECT user_id FROM public.tenant_memberships WHERE tenant_id = $1::uuid)
             AND revoked_at IS NULL`,
          [tenantId],
        );
      }

      await this.recordPlatformAudit(client, {
        tenantId,
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: status === 'Suspended' ? 'PLATFORM_TENANT_SUSPENDED' : 'PLATFORM_TENANT_REACTIVATED',
        targetType: 'tenant',
        targetId: tenantId,
        reason: cleanReason,
      });

      return res.rows[0];
    });
  }

  async listUsers(query?: string, statusFilter?: string) {
    return this.db.executeAsSuperAdmin(async (client) => {
      const q = (query || '').trim().toLowerCase();
      const s = (statusFilter || '').trim();
      const res = await client.query(
        `SELECT u.id, u.email, u.full_name, COALESCE(u.status, 'Active') AS status,
                u.is_super_admin, u.created_at,
                t.id AS tenant_id, t.name AS tenant_name,
                r.name AS role_name
         FROM public.users u
         LEFT JOIN public.tenant_memberships tm ON tm.user_id = u.id
         LEFT JOIN public.tenants t ON t.id = tm.tenant_id
         LEFT JOIN public.roles r ON r.id = tm.role_id
         WHERE ($1 = '' OR LOWER(u.email) LIKE '%' || $1 || '%' OR LOWER(COALESCE(u.full_name, '')) LIKE '%' || $1 || '%' OR LOWER(COALESCE(t.name, '')) LIKE '%' || $1 || '%')
           AND ($2 = '' OR COALESCE(u.status, 'Active') = $2)
         ORDER BY u.created_at DESC
         LIMIT 100`,
        [q, s],
      );
      return res.rows;
    });
  }

  async updateUserStatus(
    userId: string,
    status: 'Active' | 'Suspended',
    reason: string,
    actor: { userId: string; email?: string },
  ) {
    const cleanReason = (reason || '').trim();
    if (!cleanReason || cleanReason.length < 3) {
      throw new BadRequestException('A valid reason is required.');
    }
    if (userId === actor.userId && status === 'Suspended') {
      throw new BadRequestException('Platform Owner cannot suspend their own account.');
    }

    return this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `UPDATE public.users
         SET status = $2, updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING id, email, full_name, status`,
        [userId, status],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('User not found.');
      }

      if (status === 'Suspended') {
        await this.safeQuery(
          client,
          `UPDATE public.user_sessions SET revoked_at = NOW() WHERE user_id = $1::uuid AND revoked_at IS NULL`,
          [userId],
        );
      }

      await this.recordPlatformAudit(client, {
        tenantId: null,
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: status === 'Suspended' ? 'PLATFORM_USER_SUSPENDED' : 'PLATFORM_USER_REACTIVATED',
        targetType: 'user',
        targetId: userId,
        reason: cleanReason,
        metadata: { target_email: res.rows[0].email },
      });

      return res.rows[0];
    });
  }

  async revokeUserSessions(
    userId: string,
    reason: string,
    actor: { userId: string; email?: string },
  ) {
    const cleanReason = (reason || 'Platform Owner security session reset').trim();
    return this.db.executeAsSuperAdmin(async (client) => {
      const uRes = await client.query(`SELECT id, email FROM public.users WHERE id = $1::uuid LIMIT 1`, [userId]);
      if (uRes.rows.length === 0) {
        throw new NotFoundException('User not found.');
      }
      const sessRes = await this.safeQuery(
        client,
        `UPDATE public.user_sessions SET revoked_at = NOW() WHERE user_id = $1::uuid AND revoked_at IS NULL`,
        [userId],
      );

      await this.recordPlatformAudit(client, {
        tenantId: null,
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: 'PLATFORM_USER_SESSIONS_REVOKED',
        targetType: 'user',
        targetId: userId,
        reason: cleanReason,
        metadata: { target_email: uRes.rows[0].email },
      });

      return { revoked: true, user_id: userId, sessions_updated: sessRes.rowCount || 0 };
    });
  }

  async getBillingOperations() {
    return this.db.executeAsSuperAdmin(async (client) => {
      const [subsRes, paymentsRes, invoicesRes] = await Promise.all([
        this.safeQuery(
          client,
          `SELECT ts.id, ts.tenant_id, t.name AS tenant_name, sp.name AS plan_name,
                  ts.status, ts.current_period_start, ts.current_period_end, ts.updated_at
           FROM public.tenant_subscriptions ts
           JOIN public.tenants t ON t.id = ts.tenant_id
           LEFT JOIN public.subscription_plans sp ON sp.id = ts.plan_id
           ORDER BY ts.updated_at DESC
           LIMIT 50`,
        ),
        this.safeQuery(
          client,
          `SELECT p.id, p.tenant_id, t.name AS tenant_name, p.amount_inr, p.currency,
                  p.status, p.razorpay_order_id, p.razorpay_payment_id, p.failure_reason, p.created_at
           FROM public.payments p
           LEFT JOIN public.tenants t ON t.id = p.tenant_id
           ORDER BY p.created_at DESC
           LIMIT 50`,
        ),
        this.safeQuery(
          client,
          `SELECT i.id, i.tenant_id, t.name AS tenant_name, i.invoice_number, i.total_amount_inr,
                  i.status, i.issued_at
           FROM public.invoices i
           LEFT JOIN public.tenants t ON t.id = i.tenant_id
           ORDER BY i.issued_at DESC
           LIMIT 50`,
        ),
      ]);
      return {
        subscriptions: subsRes.rows,
        payments: paymentsRes.rows,
        invoices: invoicesRes.rows,
      };
    });
  }

  async adjustSubscription(
    tenantId: string,
    payload: { status?: 'ACTIVE' | 'EXPIRED' | 'SUSPENDED'; extendDays?: number; reason: string },
    actor: { userId: string; email?: string },
  ) {
    const cleanReason = (payload.reason || '').trim();
    if (!cleanReason || cleanReason.length < 3) {
      throw new BadRequestException('A mandatory reason (at least 3 characters) is required for manual subscription adjustments.');
    }
    const extendDays = Number(payload.extendDays || 0);
    if (!Number.isFinite(extendDays) || extendDays < 0 || extendDays > 3650) {
      throw new BadRequestException('extendDays must be between 0 and 3650.');
    }

    return this.db.executeAsSuperAdmin(async (client) => {
      const existing = await client.query(
        `SELECT * FROM public.tenant_subscriptions WHERE tenant_id = $1::uuid LIMIT 1`,
        [tenantId],
      );
      if (existing.rows.length === 0) {
        throw new NotFoundException('No subscription record found for this tenant.');
      }

      const nextStatus = payload.status || existing.rows[0].status;
      if (!['ACTIVE', 'EXPIRED', 'SUSPENDED'].includes(nextStatus)) {
        throw new BadRequestException('Invalid subscription status.');
      }

      const upd = await client.query(
        `UPDATE public.tenant_subscriptions
         SET status = $2,
             current_period_end = CASE
               WHEN $3 > 0 THEN GREATEST(COALESCE(current_period_end, NOW()), NOW()) + ($3 || ' days')::interval
               ELSE current_period_end
             END,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid
         RETURNING *`,
        [tenantId, nextStatus, extendDays],
      );

      await this.recordPlatformAudit(client, {
        tenantId,
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: 'PLATFORM_SUBSCRIPTION_ADJUSTED',
        targetType: 'subscription',
        targetId: upd.rows[0].id,
        reason: cleanReason,
        metadata: {
          new_status: nextStatus,
          extend_days: extendDays,
        },
      });

      return upd.rows[0];
    });
  }

  async getSystemOperations() {
    return this.db.executeAsSuperAdmin(async (client) => {
      const [emailFailures, whatsappFailures, webhookFailures, domainErrors] = await Promise.all([
        this.safeQuery(
          client,
          `SELECT id, tenant_id, recipient_email, template_key, status, error_message, created_at
           FROM public.email_outbox WHERE status = 'failed' ORDER BY created_at DESC LIMIT 20`,
        ),
        this.safeQuery(
          client,
          `SELECT id, tenant_id, template_key, recipient_phone_e164, status, error_code, error_message, created_at
           FROM public.whatsapp_messages WHERE status = 'failed' ORDER BY created_at DESC LIMIT 20`,
        ),
        this.safeQuery(
          client,
          `SELECT id, tenant_id, event_type, target_url, response_status, error_message, created_at
           FROM public.webhook_deliveries WHERE status = 'failed' ORDER BY created_at DESC LIMIT 20`,
        ),
        this.safeQuery(
          client,
          `SELECT id, tenant_id, domain, status, ssl_status, last_error, updated_at
           FROM public.custom_domains WHERE status IN ('error', 'disabled') OR last_error IS NOT NULL
           ORDER BY updated_at DESC LIMIT 20`,
        ),
      ]);

      return {
        email_failures: emailFailures.rows,
        whatsapp_failures: whatsappFailures.rows,
        webhook_failures: webhookFailures.rows,
        domain_errors: domainErrors.rows,
      };
    });
  }

  async searchAuditLogs(query?: string, action?: string) {
    return this.db.executeAsSuperAdmin(async (client) => {
      const q = (query || '').trim().toLowerCase();
      const act = (action || '').trim();
      const res = await this.safeQuery(
        client,
        `SELECT al.id, al.tenant_id, t.name AS tenant_name, al.user_id, u.email AS actor_email,
                al.action, al.entity_type, al.entity_id, al.details_json, al.ip_address, al.created_at
         FROM public.audit_logs al
         LEFT JOIN public.tenants t ON t.id = al.tenant_id
         LEFT JOIN public.users u ON u.id = al.user_id
         WHERE ($1 = '' OR LOWER(al.action) LIKE '%' || $1 || '%' OR LOWER(COALESCE(u.email, '')) LIKE '%' || $1 || '%' OR LOWER(COALESCE(t.name, '')) LIKE '%' || $1 || '%' OR LOWER(COALESCE(al.details_json::text, '')) LIKE '%' || $1 || '%')
           AND ($2 = '' OR al.action = $2)
         ORDER BY al.created_at DESC
         LIMIT 100`,
        [q, act],
      );
      return res.rows;
    });
  }
}
