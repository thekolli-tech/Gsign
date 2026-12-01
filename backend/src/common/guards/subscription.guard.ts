import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DatabaseService } from '../../database/database.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import {
  IS_PUBLIC_KEY,
  REQUIRE_FEATURE_KEY,
  SKIP_SUBSCRIPTION_KEY,
} from '../decorators/auth.decorators';
import {
  EntitlementFeatureKey,
  resolvePlanFeatures,
} from '../../subscriptions/entitlement.service';

export { SKIP_SUBSCRIPTION_KEY };

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly db: DatabaseService,
    @Optional() private readonly webhooksService?: WebhooksService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const skipSubscription = this.reflector.getAllAndOverride<boolean>(SKIP_SUBSCRIPTION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skipSubscription) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    const tenantId = request.tenantId || request.session?.tenantId;

    if (!user) {
      throw new ForbiddenException('Unauthenticated request');
    }

    // RULE 1: Platform Owner and Super Admin NEVER require a subscription and are NEVER blocked
    if (user.isPlatformOwner || user.isSuperAdmin || user.role === 'PLATFORM_OWNER') {
      return true;
    }

    // If user has no tenant attached, subscription check cannot be evaluated here
    if (!tenantId) {
      return true;
    }

    // Query active subscription & tenant status within RLS tenant context
    const subRes = await this.db.executeWithTenantContext(tenantId, async (client) => {
      return client.query(
        `SELECT ts.id, ts.status, ts.current_period_start, ts.current_period_end,
                p.name as plan_name, p.slug as plan_slug,
                t.status as tenant_status, (to_jsonb(t)->>'deleted_at') as tenant_deleted_at
         FROM tenant_subscriptions ts
         JOIN tenants t ON ts.tenant_id = t.id
         JOIN subscription_plans p ON ts.plan_id = p.id
         WHERE ts.tenant_id = $1`,
        [tenantId]
      );
    });

    if (subRes.rows.length === 0) {
      throw new ForbiddenException({
        message:
          'Workspace access blocked: No subscription record found. GSIGN requires an active paid subscription plan (No free trials permitted).',
        error_code: 'SUBSCRIPTION_INACTIVE',
      });
    }

    const sub = subRes.rows[0];
    if (sub.tenant_deleted_at || sub.tenant_status === 'Archived') {
      throw new ForbiddenException({
        message: 'Workspace access blocked: This company workspace has been archived.',
        error_code: 'WORKSPACE_ARCHIVED',
      });
    }
    const now = new Date();

    switch (sub.status) {
      case 'ACTIVE': {
        if (sub.current_period_end && new Date(sub.current_period_end) <= now) {
          // Automatic expiration with zero free grace period
          await this.db.executeWithTenantContext(tenantId, async (client) => {
            await client.query(
              `UPDATE tenant_subscriptions SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1`,
              [sub.id],
            );
          });
          this.webhooksService
            ?.emitEvent(
              tenantId,
              'subscription.expired',
              {
                subscription_id: sub.id,
                plan_name: sub.plan_name,
                plan_slug: sub.plan_slug,
                expired_at: sub.current_period_end,
              },
              `subscription.expired:${sub.id}:${String(sub.current_period_end)}`,
            )
            .catch(() => {});
          throw new ForbiddenException({
            message:
              'Paid workspace access blocked: Your company subscription has expired. Please renew your subscription.',
            error_code: 'SUBSCRIPTION_EXPIRED',
          });
        }
        break;
      }
      case 'PENDING':
      case 'PAYMENT_PENDING':
        throw new ForbiddenException({
          message:
            'Paid workspace access blocked: Company registration is awaiting payment verification.',
          error_code: 'SUBSCRIPTION_INACTIVE',
        });
      case 'PAST_DUE':
        throw new ForbiddenException({
          message: 'Paid workspace access blocked: Subscription payment is overdue.',
          error_code: 'SUBSCRIPTION_EXPIRED',
        });
      case 'SUSPENDED':
        throw new ForbiddenException({
          message:
            'Workspace access blocked: Company workspace has been suspended.',
          error_code: 'SUBSCRIPTION_SUSPENDED',
        });
      case 'EXPIRED':
        throw new ForbiddenException({
          message:
            'Paid workspace access blocked: Company subscription has expired. Please renew to regain access.',
          error_code: 'SUBSCRIPTION_EXPIRED',
        });
      case 'CANCELLED': {
        if (sub.current_period_end && new Date(sub.current_period_end) > now) {
          break; // Still within pre-paid period
        }
        throw new ForbiddenException({
          message:
            'Workspace access blocked: Subscription was cancelled and the billing period has concluded.',
          error_code: 'SUBSCRIPTION_EXPIRED',
        });
      }
      default:
        throw new ForbiddenException({
          message: `Workspace access blocked: Subscription status is '${sub.status}'. Paid subscription required.`,
          error_code: 'SUBSCRIPTION_INACTIVE',
        });
    }

    // Check plan-level feature entitlement if @RequireFeature(...) is applied
    const requiredFeature = this.reflector.getAllAndOverride<EntitlementFeatureKey | undefined>(
      REQUIRE_FEATURE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (requiredFeature) {
      const features = resolvePlanFeatures(sub.plan_slug);
      if (!features[requiredFeature]) {
        throw new ForbiddenException({
          message: `Feature '${requiredFeature}' is not included in your ${sub.plan_name || 'current'} plan. Please upgrade your subscription.`,
          error_code: 'FEATURE_NOT_INCLUDED',
          required_feature: requiredFeature,
          current_plan: sub.plan_slug,
        });
      }
    }

    return true;
  }
}
