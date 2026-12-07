import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PoolClient } from 'pg';
import { DatabaseService } from '../database/database.service';

export type EntitlementFeatureKey =
  | 'standard_templates'
  | 'email_otp'
  | 'audit_trail'
  | 'custom_branding'
  | 'advanced_workflows'
  | 'reports'
  | 'custom_domain'
  | 'dedicated_integrations'
  | 'priority_support';

export type PlanFeatureMap = Record<EntitlementFeatureKey, boolean>;

export const CANONICAL_PLAN_FEATURES: Record<string, PlanFeatureMap> = {
  starter: {
    standard_templates: true,
    email_otp: true,
    audit_trail: true,
    custom_branding: false,
    advanced_workflows: false,
    reports: false,
    custom_domain: false,
    dedicated_integrations: false,
    priority_support: false,
  },
  business: {
    standard_templates: true,
    email_otp: true,
    audit_trail: true,
    custom_branding: true,
    advanced_workflows: false,
    reports: false,
    custom_domain: false,
    dedicated_integrations: false,
    priority_support: false,
  },
  professional: {
    standard_templates: true,
    email_otp: true,
    audit_trail: true,
    custom_branding: true,
    advanced_workflows: true,
    reports: true,
    custom_domain: false,
    dedicated_integrations: false,
    priority_support: false,
  },
  complete_ai: {
    standard_templates: true,
    email_otp: true,
    audit_trail: true,
    custom_branding: true,
    advanced_workflows: true,
    reports: true,
    custom_domain: false,
    dedicated_integrations: false,
    priority_support: false,
  },
  enterprise: {
    standard_templates: true,
    email_otp: true,
    audit_trail: true,
    custom_branding: true,
    advanced_workflows: true,
    reports: true,
    custom_domain: true,
    dedicated_integrations: true,
    priority_support: true,
  },
};

export const ALL_FEATURES_TRUE: PlanFeatureMap = { ...CANONICAL_PLAN_FEATURES.enterprise };
export const ALL_FEATURES_FALSE: PlanFeatureMap = {
  standard_templates: false,
  email_otp: false,
  audit_trail: false,
  custom_branding: false,
  advanced_workflows: false,
  reports: false,
  custom_domain: false,
  dedicated_integrations: false,
  priority_support: false,
};

export function resolvePlanFeatures(planSlug?: string | null): PlanFeatureMap {
  const slug = String(planSlug || '').trim().toLowerCase();
  return { ...(CANONICAL_PLAN_FEATURES[slug] || CANONICAL_PLAN_FEATURES.starter) };
}

export const PLAN_AI_AGREEMENT_LIMITS: Record<string, number> = {
  starter: 5,
  business: 20,
  professional: 50,
  complete_ai: -1,
  enterprise: -1,
};

export function resolvePlanAiAgreementLimit(planSlug?: string | null): number {
  const slug = String(planSlug || '').trim().toLowerCase();
  if (slug in PLAN_AI_AGREEMENT_LIMITS) {
    return PLAN_AI_AGREEMENT_LIMITS[slug];
  }
  return PLAN_AI_AGREEMENT_LIMITS.starter;
}

/**
 * Computes the active monthly quota window [windowStart, windowEnd) anchored to
 * the subscription's actual billing cycle start/end (falling back to UTC month).
 */
export function computeBillingMonthWindow(
  currentPeriodStart?: Date | string | null,
  currentPeriodEnd?: Date | string | null,
  now: Date = new Date(),
): { windowStart: Date; windowEnd: Date } {
  if (currentPeriodStart) {
    const base = new Date(currentPeriodStart);
    if (!Number.isNaN(base.getTime()) && base <= now) {
      let windowStart = new Date(base.getTime());
      for (let i = 0; i < 24; i++) {
        const next = new Date(windowStart.getTime());
        next.setUTCMonth(next.getUTCMonth() + 1);
        if (next > now) {
          const endCap = currentPeriodEnd ? new Date(currentPeriodEnd) : null;
          const windowEnd =
            endCap && !Number.isNaN(endCap.getTime()) && endCap > windowStart && endCap < next
              ? endCap
              : next;
          return { windowStart, windowEnd };
        }
        windowStart = next;
      }
    }
  }
  const windowStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  const windowEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0));
  return { windowStart, windowEnd };
}

export interface TenantEntitlements {
  is_platform_owner: boolean;
  exempt_from_quotas: boolean;
  has_subscription: boolean;
  plan_id: string | null;
  plan_name: string | null;
  plan_slug: string | null;
  status: string;
  billing_cycle: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  can_access_paid_services: boolean;
  is_expired: boolean;
  features: PlanFeatureMap;
  max_users: number;
  active_users: number;
  pending_invitations: number;
  remaining_users: number | null;
  users_over_limit: boolean;
  max_agreements_per_month: number;
  max_ai_agreements_per_month?: number;
  agreements_created: number;
  agreements_completed: number;
  remaining_agreements: number | null;
  credits_purchased?: number;
  credits_consumed?: number;
  credits_reversed?: number;
  credits_remaining?: number;
  total_additional_available?: number | null;
  period_start?: string;
  period_end?: string;
  message?: string;
}

@Injectable()
export class EntitlementService {
  constructor(private readonly db: DatabaseService) {}

  isPlatformOwnerActor(user?: any): boolean {
    return Boolean(
      user?.isPlatformOwner || user?.isSuperAdmin || user?.role === 'PLATFORM_OWNER',
    );
  }

  async getTenantEntitlements(
    tenantId: string | null | undefined,
    user?: any,
    existingClient?: PoolClient,
  ): Promise<TenantEntitlements> {
    if (this.isPlatformOwnerActor(user) && !tenantId) {
      return {
        is_platform_owner: true,
        exempt_from_quotas: true,
        has_subscription: false,
        plan_id: null,
        plan_name: 'Platform Owner',
        plan_slug: 'enterprise',
        status: 'EXEMPT',
        billing_cycle: null,
        current_period_start: null,
        current_period_end: null,
        can_access_paid_services: true,
        is_expired: false,
        features: { ...ALL_FEATURES_TRUE },
        max_users: -1,
        active_users: 0,
        pending_invitations: 0,
        remaining_users: null,
        users_over_limit: false,
        max_agreements_per_month: -1,
        agreements_created: 0,
        agreements_completed: 0,
        remaining_agreements: null,
        message: 'Platform Owner is exempt from tenant subscription and quota restrictions.',
      };
    }

    if (!tenantId) {
      throw new BadRequestException('No tenant context provided');
    }

    const runQuery = async (client: PoolClient): Promise<TenantEntitlements> => {
      const subRes = await client.query(
        `SELECT ts.id, ts.tenant_id, ts.plan_id, ts.billing_cycle, ts.status,
                ts.current_period_start, ts.current_period_end,
                sp.name AS plan_name, sp.slug AS plan_slug,
                sp.max_agreements_per_month, sp.max_users,
                t.status AS tenant_status,
                (to_jsonb(t)->>'deleted_at') AS tenant_deleted_at
         FROM tenant_subscriptions ts
         JOIN subscription_plans sp ON ts.plan_id = sp.id
         JOIN tenants t ON ts.tenant_id = t.id
         WHERE ts.tenant_id = $1::uuid
         LIMIT 1`,
        [tenantId],
      );

      const periodRes = await client.query(
        `SELECT date_trunc('month', NOW() AT TIME ZONE 'UTC')::date AS period_start,
                (date_trunc('month', NOW() AT TIME ZONE 'UTC') + INTERVAL '1 month - 1 day')::date AS period_end`,
      );
      const { period_start: periodStart, period_end: periodEnd } = periodRes.rows[0] || {};

      const usageRes = await client.query(
        `SELECT agreements_created, agreements_completed
         FROM usage_records
         WHERE tenant_id = $1::uuid AND period_start = $2::date
         LIMIT 1`,
        [tenantId, periodStart],
      );

      const agCountRes = await client.query(
        `SELECT COUNT(*)::int AS created_cnt,
                COUNT(*) FILTER (WHERE status = 'Completed')::int AS completed_cnt
         FROM agreements
         WHERE tenant_id = $1::uuid
           AND created_at >= date_trunc('month', NOW() AT TIME ZONE 'UTC')`,
        [tenantId],
      );

      const seatRes = await client.query(
        `SELECT COUNT(*)::int AS active_users
         FROM tenant_memberships
         WHERE tenant_id = $1::uuid AND status = 'Active'`,
        [tenantId],
      );

      const pendingInvRes = await client.query(
        `SELECT COUNT(*)::int AS pending_invitations
         FROM invitations
         WHERE tenant_id = $1::uuid AND accepted_at IS NULL AND expires_at > NOW()`,
        [tenantId],
      );

      const agreementsCreated = Math.max(
        Number(usageRes.rows[0]?.agreements_created || 0),
        Number(agCountRes.rows[0]?.created_cnt || 0),
      );
      const agreementsCompleted = Math.max(
        Number(usageRes.rows[0]?.agreements_completed || 0),
        Number(agCountRes.rows[0]?.completed_cnt || 0),
      );
      const activeUsers = Number(seatRes.rows[0]?.active_users || 0);
      const pendingInvitations = Number(pendingInvRes.rows[0]?.pending_invitations || 0);

      let creditsPurchased = 0;
      let creditsConsumed = 0;
      let creditsReversed = 0;
      let creditsRemaining = 0;
      try {
        const creditRes = await client.query(
          `SELECT credits_purchased, credits_consumed, credits_reversed, credits_remaining
           FROM document_credit_wallets
           WHERE tenant_id = $1::uuid`,
          [tenantId],
        );
        if (creditRes.rows[0]) {
          creditsPurchased = Number(creditRes.rows[0].credits_purchased || 0);
          creditsConsumed = Number(creditRes.rows[0].credits_consumed || 0);
          creditsReversed = Number(creditRes.rows[0].credits_reversed || 0);
          creditsRemaining = Number(creditRes.rows[0].credits_remaining || 0);
        }
      } catch {
        // Wallet table may not exist in older mocked test schemas; treat as 0
      }

      if (subRes.rows.length === 0) {
        return {
          is_platform_owner: this.isPlatformOwnerActor(user),
          exempt_from_quotas: this.isPlatformOwnerActor(user),
          has_subscription: false,
          plan_id: null,
          plan_name: null,
          plan_slug: null,
          status: 'NONE',
          billing_cycle: null,
          current_period_start: null,
          current_period_end: null,
          can_access_paid_services: this.isPlatformOwnerActor(user),
          is_expired: false,
          features: this.isPlatformOwnerActor(user) ? { ...ALL_FEATURES_TRUE } : { ...ALL_FEATURES_FALSE },
          max_users: 0,
          active_users: activeUsers,
          pending_invitations: pendingInvitations,
          remaining_users: 0,
          users_over_limit: false,
          max_agreements_per_month: 0,
          agreements_created: agreementsCreated,
          agreements_completed: agreementsCompleted,
          remaining_agreements: 0,
          credits_purchased: creditsPurchased,
          credits_consumed: creditsConsumed,
          credits_reversed: creditsReversed,
          credits_remaining: creditsRemaining,
          total_additional_available: creditsRemaining,
          period_start: periodStart,
          period_end: periodEnd,
        };
      }

      const sub = subRes.rows[0];
      const now = new Date();
      let effectiveStatus = String(sub.status || 'NONE').toUpperCase();
      const periodEndTime = sub.current_period_end ? new Date(sub.current_period_end) : null;

      // Automatic expiration (no free grace period)
      if (effectiveStatus === 'ACTIVE' && periodEndTime && periodEndTime <= now) {
        effectiveStatus = 'EXPIRED';
        await client.query(
          `UPDATE tenant_subscriptions SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1::uuid`,
          [sub.id],
        );
      }

      const isArchived = Boolean(sub.tenant_deleted_at || sub.tenant_status === 'Archived');
      const isExpired =
        effectiveStatus === 'EXPIRED' ||
        (effectiveStatus === 'CANCELLED' && Boolean(periodEndTime && periodEndTime <= now));

      const isEntitledStatus =
        effectiveStatus === 'ACTIVE' ||
        (effectiveStatus === 'CANCELLED' && Boolean(periodEndTime && periodEndTime > now));

      const isOwner = this.isPlatformOwnerActor(user);
      const canAccess = isOwner || (!isArchived && isEntitledStatus && !isExpired);

      const maxAgreements = Number(sub.max_agreements_per_month);
      const maxUsers = Number(sub.max_users);
      const planFeatures = canAccess ? resolvePlanFeatures(sub.plan_slug) : { ...ALL_FEATURES_FALSE };

      return {
        is_platform_owner: isOwner,
        exempt_from_quotas: isOwner,
        has_subscription: true,
        plan_id: sub.plan_id || null,
        plan_name: sub.plan_name,
        plan_slug: sub.plan_slug,
        status: effectiveStatus,
        billing_cycle: sub.billing_cycle,
        current_period_start: sub.current_period_start,
        current_period_end: sub.current_period_end,
        can_access_paid_services: canAccess,
        is_expired: isExpired,
        features: isOwner ? { ...ALL_FEATURES_TRUE } : planFeatures,
        max_users: maxUsers,
        active_users: activeUsers,
        pending_invitations: pendingInvitations,
        remaining_users:
          maxUsers === -1 ? null : Math.max(0, maxUsers - (activeUsers + pendingInvitations)),
        users_over_limit: maxUsers !== -1 && activeUsers > maxUsers,
        max_agreements_per_month: maxAgreements,
        max_ai_agreements_per_month: isOwner ? -1 : resolvePlanAiAgreementLimit(sub.plan_slug),
        agreements_created: agreementsCreated,
        agreements_completed: agreementsCompleted,
        remaining_agreements:
          maxAgreements === -1 ? null : Math.max(0, maxAgreements - agreementsCreated),
        credits_purchased: creditsPurchased,
        credits_consumed: creditsConsumed,
        credits_reversed: creditsReversed,
        credits_remaining: creditsRemaining,
        total_additional_available:
          maxAgreements === -1
            ? null
            : Math.max(0, maxAgreements - agreementsCreated) + creditsRemaining,
        period_start: periodStart,
        period_end: periodEnd,
      };
    };

    if (existingClient) {
      return runQuery(existingClient);
    }
    return this.db.executeWithTenantContext(tenantId, runQuery);
  }

  async assertFeatureAllowed(
    tenantId: string | null | undefined,
    feature: EntitlementFeatureKey,
    user?: any,
    existingClient?: PoolClient,
  ): Promise<TenantEntitlements> {
    if (this.isPlatformOwnerActor(user)) {
      return this.getTenantEntitlements(tenantId, user, existingClient);
    }
    const ent = await this.getTenantEntitlements(tenantId, user, existingClient);
    if (!ent.can_access_paid_services) {
      throw new ForbiddenException({
        message: ent.is_expired
          ? 'Paid workspace access blocked: Your company subscription has expired. Please renew your subscription.'
          : `Paid workspace access blocked: Subscription status is '${ent.status}'.`,
        error_code: ent.is_expired ? 'SUBSCRIPTION_EXPIRED' : 'SUBSCRIPTION_INACTIVE',
        subscription_status: ent.status,
      });
    }
    if (!ent.features[feature]) {
      throw new ForbiddenException({
        message: `Feature '${feature}' is not included in the ${ent.plan_name || 'current'} plan. Please upgrade your subscription.`,
        error_code: 'FEATURE_NOT_INCLUDED',
        required_feature: feature,
        current_plan: ent.plan_slug,
      });
    }
    return ent;
  }

  async assertCanConsumeDocumentQuota(
    client: PoolClient,
    tenantId: string,
    user?: any,
  ): Promise<void> {
    if (this.isPlatformOwnerActor(user)) {
      return;
    }

    // Lock tenant row to serialize concurrent monthly agreement quota checks
    await client.query(`SELECT id FROM tenants WHERE id = $1::uuid FOR UPDATE`, [tenantId]);

    const ent = await this.getTenantEntitlements(tenantId, user, client);
    if (!ent.can_access_paid_services) {
      throw new ForbiddenException({
        message: ent.is_expired
          ? 'Paid workspace access blocked: Your company subscription has expired. Please renew to create documents.'
          : 'An active subscription plan is required to create agreements.',
        error_code: ent.is_expired ? 'SUBSCRIPTION_EXPIRED' : 'SUBSCRIPTION_INACTIVE',
      });
    }

    await client.query(
      `INSERT INTO usage_records (tenant_id, period_start, period_end)
       VALUES (
         $1::uuid,
         date_trunc('month', NOW() AT TIME ZONE 'UTC')::date,
         (date_trunc('month', NOW() AT TIME ZONE 'UTC') + INTERVAL '1 month - 1 day')::date
       )
       ON CONFLICT (tenant_id, period_start) DO NOTHING`,
      [tenantId],
    );

    const usageRes = await client.query(
      `SELECT
         ur.agreements_created::int AS recorded_created,
         (
           SELECT COUNT(*)::int
           FROM agreements a
           WHERE a.tenant_id = $1::uuid
             AND a.created_at >= date_trunc('month', NOW() AT TIME ZONE 'UTC')
             AND a.created_at < date_trunc('month', NOW() AT TIME ZONE 'UTC') + INTERVAL '1 month'
         ) AS actual_created
       FROM usage_records ur
       WHERE ur.tenant_id = $1::uuid
         AND ur.period_start = date_trunc('month', NOW() AT TIME ZONE 'UTC')::date
       FOR UPDATE`,
      [tenantId],
    );

    const usedAgreements = Math.max(
      Number(usageRes.rows[0]?.recorded_created ?? 0),
      Number(usageRes.rows[0]?.actual_created ?? 0),
    );
    const maxAgreements = Number(ent.max_agreements_per_month);
    if (maxAgreements !== -1 && usedAgreements >= maxAgreements) {
      if ((ent.credits_remaining ?? 0) > 0) {
        return;
      }
      throw new ConflictException({
        message: `Monthly document limit (${maxAgreements}) reached for the ${ent.plan_name} plan. Please purchase additional document credits or upgrade your subscription to create more documents.`,
        error_code: 'DOCUMENT_QUOTA_EXCEEDED',
        limit: maxAgreements,
        used: usedAgreements,
        credits_remaining: 0,
      });
    }
  }

  async assertCanAddOrActivateUser(
    client: PoolClient,
    tenantId: string,
    options?: { includePendingInvites?: boolean; user?: any },
  ): Promise<void> {
    if (this.isPlatformOwnerActor(options?.user)) {
      return;
    }
    const ent = await this.getTenantEntitlements(tenantId, options?.user, client);
    if (!ent.can_access_paid_services) {
      throw new ForbiddenException({
        message: ent.is_expired
          ? 'Paid workspace access blocked: Subscription expired. Renew to manage team members.'
          : 'An active subscription plan is required to manage team members.',
        error_code: ent.is_expired ? 'SUBSCRIPTION_EXPIRED' : 'SUBSCRIPTION_INACTIVE',
      });
    }
    if (ent.max_users === -1) return;

    const currentCount = options?.includePendingInvites
      ? ent.active_users + ent.pending_invitations
      : ent.active_users;

    if (currentCount >= ent.max_users) {
      throw new ConflictException({
        message: `Team member limit (${ent.max_users}) reached for the ${ent.plan_name} plan. Please upgrade your subscription to add or activate more users.`,
        error_code: 'USER_LIMIT_EXCEEDED',
        limit: ent.max_users,
        used: currentCount,
      });
    }
  }
}
