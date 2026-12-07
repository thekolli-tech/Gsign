import {
  CANONICAL_PLAN_FEATURES,
  resolvePlanFeatures,
  ALL_FEATURES_TRUE,
  ALL_FEATURES_FALSE,
  EntitlementService,
} from './entitlement.service';

/* ------------------------------------------------------------------ */
/*  Pure-function tests (no DB / no DI required)                      */
/* ------------------------------------------------------------------ */

describe('resolvePlanFeatures', () => {
  it('returns starter features for "starter"', () => {
    const f = resolvePlanFeatures('starter');
    expect(f.standard_templates).toBe(true);
    expect(f.email_otp).toBe(true);
    expect(f.audit_trail).toBe(true);
    expect(f.custom_branding).toBe(false);
    expect(f.advanced_workflows).toBe(false);
    expect(f.reports).toBe(false);
    expect(f.custom_domain).toBe(false);
    expect(f.dedicated_integrations).toBe(false);
    expect(f.priority_support).toBe(false);
  });

  it('returns business features for "business"', () => {
    const f = resolvePlanFeatures('business');
    expect(f.custom_branding).toBe(true);
    expect(f.advanced_workflows).toBe(false);
    expect(f.reports).toBe(false);
  });

  it('returns professional features for "professional"', () => {
    const f = resolvePlanFeatures('professional');
    expect(f.custom_branding).toBe(true);
    expect(f.advanced_workflows).toBe(true);
    expect(f.reports).toBe(true);
    expect(f.custom_domain).toBe(false);
    expect(f.dedicated_integrations).toBe(false);
  });

  it('returns enterprise features for "enterprise"', () => {
    const f = resolvePlanFeatures('enterprise');
    expect(f.custom_branding).toBe(true);
    expect(f.advanced_workflows).toBe(true);
    expect(f.reports).toBe(true);
    expect(f.custom_domain).toBe(true);
    expect(f.dedicated_integrations).toBe(true);
    expect(f.priority_support).toBe(true);
  });

  it('defaults to starter for unknown slugs', () => {
    expect(resolvePlanFeatures('nonexistent')).toEqual(CANONICAL_PLAN_FEATURES.starter);
  });

  it('defaults to starter for null/undefined', () => {
    expect(resolvePlanFeatures(null)).toEqual(CANONICAL_PLAN_FEATURES.starter);
    expect(resolvePlanFeatures(undefined)).toEqual(CANONICAL_PLAN_FEATURES.starter);
  });

  it('is case-insensitive', () => {
    expect(resolvePlanFeatures('STARTER')).toEqual(CANONICAL_PLAN_FEATURES.starter);
    expect(resolvePlanFeatures('Business')).toEqual(CANONICAL_PLAN_FEATURES.business);
  });
});

describe('ALL_FEATURES_TRUE', () => {
  it('has all 9 feature keys set to true', () => {
    const keys = Object.keys(ALL_FEATURES_TRUE);
    expect(keys).toHaveLength(9);
    for (const key of keys) {
      expect(ALL_FEATURES_TRUE[key as keyof typeof ALL_FEATURES_TRUE]).toBe(true);
    }
  });
});

describe('ALL_FEATURES_FALSE', () => {
  it('has all 9 feature keys set to false', () => {
    const keys = Object.keys(ALL_FEATURES_FALSE);
    expect(keys).toHaveLength(9);
    for (const key of keys) {
      expect(ALL_FEATURES_FALSE[key as keyof typeof ALL_FEATURES_FALSE]).toBe(false);
    }
  });
});

describe('CANONICAL_PLAN_FEATURES', () => {
  const plans = ['starter', 'business', 'professional', 'complete_ai', 'enterprise'];
  it('has exactly 5 plan entries', () => {
    expect(Object.keys(CANONICAL_PLAN_FEATURES)).toHaveLength(5);
  });
  for (const plan of plans) {
    it(`${plan} plan has all 9 feature keys`, () => {
      expect(Object.keys(CANONICAL_PLAN_FEATURES[plan])).toHaveLength(9);
    });
  }
  it('features are progressively inclusive (each higher plan includes all lower plan features)', () => {
    for (const key of Object.keys(CANONICAL_PLAN_FEATURES.starter)) {
      const fk = key as keyof typeof CANONICAL_PLAN_FEATURES.starter;
      // If starter has it, business must too
      if (CANONICAL_PLAN_FEATURES.starter[fk]) {
        expect(CANONICAL_PLAN_FEATURES.business[fk]).toBe(true);
      }
      // If business has it, professional must too
      if (CANONICAL_PLAN_FEATURES.business[fk]) {
        expect(CANONICAL_PLAN_FEATURES.professional[fk]).toBe(true);
      }
      // If professional has it, enterprise must too
      if (CANONICAL_PLAN_FEATURES.professional[fk]) {
        expect(CANONICAL_PLAN_FEATURES.enterprise[fk]).toBe(true);
      }
    }
  });
});

/* ------------------------------------------------------------------ */
/*  EntitlementService - mocked DB tests                              */
/* ------------------------------------------------------------------ */

describe('EntitlementService', () => {
  let service: EntitlementService;
  let mockClient: any;
  let mockDb: any;

  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
    };
    mockDb = {
      executeWithTenantContext: jest.fn((tenantId: string, fn: (c: any) => any) => fn(mockClient)),
    };
    service = new EntitlementService(mockDb as any);
  });

  describe('isPlatformOwnerActor', () => {
    it('returns true for isPlatformOwner flag', () => {
      expect(service.isPlatformOwnerActor({ isPlatformOwner: true })).toBe(true);
    });
    it('returns true for isSuperAdmin flag', () => {
      expect(service.isPlatformOwnerActor({ isSuperAdmin: true })).toBe(true);
    });
    it('returns true for PLATFORM_OWNER role', () => {
      expect(service.isPlatformOwnerActor({ role: 'PLATFORM_OWNER' })).toBe(true);
    });
    it('returns false for ordinary users', () => {
      expect(service.isPlatformOwnerActor({ role: 'Company Admin' })).toBe(false);
      expect(service.isPlatformOwnerActor(undefined)).toBe(false);
      expect(service.isPlatformOwnerActor(null)).toBe(false);
    });
  });

  describe('getTenantEntitlements', () => {
    it('returns exempt entitlements for Platform Owner without tenantId', async () => {
      const ent = await service.getTenantEntitlements(null, { isPlatformOwner: true });
      expect(ent.is_platform_owner).toBe(true);
      expect(ent.exempt_from_quotas).toBe(true);
      expect(ent.can_access_paid_services).toBe(true);
      expect(ent.is_expired).toBe(false);
      expect(ent.features).toEqual(ALL_FEATURES_TRUE);
      expect(ent.max_users).toBe(-1);
      expect(ent.max_agreements_per_month).toBe(-1);
    });

    it('throws for null tenantId without platform owner', async () => {
      await expect(service.getTenantEntitlements(null, { role: 'Company Admin' }))
        .rejects.toThrow('No tenant context provided');
    });

    it('returns NONE status when no subscription exists', async () => {
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // sub query
        .mockResolvedValueOnce({ rows: [{ period_start: '2026-11-01', period_end: '2026-11-30' }] }) // period
        .mockResolvedValueOnce({ rows: [] }) // usage
        .mockResolvedValueOnce({ rows: [{ created_cnt: 0, completed_cnt: 0 }] }) // agreement count
        .mockResolvedValueOnce({ rows: [{ active_users: 1 }] }) // seats
        .mockResolvedValueOnce({ rows: [{ pending_invitations: 0 }] }); // invitations

      const ent = await service.getTenantEntitlements('tenant-1', { role: 'Company Admin' });
      expect(ent.has_subscription).toBe(false);
      expect(ent.status).toBe('NONE');
      expect(ent.can_access_paid_services).toBe(false);
      expect(ent.features).toEqual(ALL_FEATURES_FALSE);
    });

    it('returns ACTIVE entitlements for valid subscription', async () => {
      const futureDate = new Date(Date.now() + 86400000 * 30).toISOString(); // 30 days from now
      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            id: 'sub-1', tenant_id: 'tenant-1', plan_id: 'plan-1',
            billing_cycle: 'monthly', status: 'ACTIVE',
            current_period_start: new Date().toISOString(),
            current_period_end: futureDate,
            plan_name: 'Business Plan', plan_slug: 'business',
            max_agreements_per_month: 100, max_users: 5,
            tenant_status: 'Active', tenant_deleted_at: null,
          }],
        })
        .mockResolvedValueOnce({ rows: [{ period_start: '2026-11-01', period_end: '2026-11-30' }] })
        .mockResolvedValueOnce({ rows: [{ agreements_created: 10, agreements_completed: 5 }] })
        .mockResolvedValueOnce({ rows: [{ created_cnt: 10, completed_cnt: 5 }] })
        .mockResolvedValueOnce({ rows: [{ active_users: 3 }] })
        .mockResolvedValueOnce({ rows: [{ pending_invitations: 1 }] });

      const ent = await service.getTenantEntitlements('tenant-1', { role: 'Company Admin' });
      expect(ent.has_subscription).toBe(true);
      expect(ent.status).toBe('ACTIVE');
      expect(ent.can_access_paid_services).toBe(true);
      expect(ent.is_expired).toBe(false);
      expect(ent.plan_slug).toBe('business');
      expect(ent.features.custom_branding).toBe(true);
      expect(ent.features.advanced_workflows).toBe(false);
      expect(ent.max_users).toBe(5);
      expect(ent.active_users).toBe(3);
      expect(ent.remaining_users).toBe(1); // 5 - (3 + 1 pending)
      expect(ent.max_agreements_per_month).toBe(100);
      expect(ent.agreements_created).toBe(10);
      expect(ent.remaining_agreements).toBe(90);
    });

    it('auto-expires ACTIVE subscription past period_end (zero grace period)', async () => {
      const pastDate = new Date(Date.now() - 86400000).toISOString(); // 1 day ago
      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            id: 'sub-1', tenant_id: 'tenant-1', plan_id: 'plan-1',
            billing_cycle: 'monthly', status: 'ACTIVE',
            current_period_start: new Date(Date.now() - 86400000 * 31).toISOString(),
            current_period_end: pastDate,
            plan_name: 'Starter Plan', plan_slug: 'starter',
            max_agreements_per_month: 25, max_users: 2,
            tenant_status: 'Active', tenant_deleted_at: null,
          }],
        })
        .mockResolvedValueOnce({ rows: [{ period_start: '2026-11-01', period_end: '2026-11-30' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ created_cnt: 0, completed_cnt: 0 }] })
        .mockResolvedValueOnce({ rows: [{ active_users: 1 }] })
        .mockResolvedValueOnce({ rows: [{ pending_invitations: 0 }] });

      const ent = await service.getTenantEntitlements('tenant-1', { role: 'Company Admin' }, mockClient);
      expect(ent.status).toBe('EXPIRED');
      expect(ent.is_expired).toBe(true);
      expect(ent.can_access_paid_services).toBe(false);

      // Verify the UPDATE query was called to persist expiration
      const updateCall = mockClient.query.mock.calls.find(
        (call: any[]) => typeof call[0] === 'string' && call[0].includes("SET status = 'EXPIRED'"),
      );
      expect(updateCall).toBeTruthy();
    });

    it('Platform Owner retains full access even when tenant subscription is expired', async () => {
      const pastDate = new Date(Date.now() - 86400000).toISOString();
      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            id: 'sub-1', tenant_id: 'tenant-1', plan_id: 'plan-1',
            billing_cycle: 'monthly', status: 'ACTIVE',
            current_period_start: new Date(Date.now() - 86400000 * 31).toISOString(),
            current_period_end: pastDate,
            plan_name: 'Starter Plan', plan_slug: 'starter',
            max_agreements_per_month: 25, max_users: 2,
            tenant_status: 'Active', tenant_deleted_at: null,
          }],
        })
        .mockResolvedValueOnce({ rows: [{ period_start: '2026-11-01', period_end: '2026-11-30' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ created_cnt: 0, completed_cnt: 0 }] })
        .mockResolvedValueOnce({ rows: [{ active_users: 1 }] })
        .mockResolvedValueOnce({ rows: [{ pending_invitations: 0 }] });

      const ent = await service.getTenantEntitlements('tenant-1', { isPlatformOwner: true }, mockClient);
      expect(ent.is_platform_owner).toBe(true);
      expect(ent.can_access_paid_services).toBe(true);
      expect(ent.features).toEqual(ALL_FEATURES_TRUE);
    });
  });

  describe('assertFeatureAllowed', () => {
    it('allows platform owner regardless of feature', async () => {
      const ent = await service.assertFeatureAllowed(null, 'custom_domain', { isPlatformOwner: true });
      expect(ent.is_platform_owner).toBe(true);
    });

    it('throws FEATURE_NOT_INCLUDED for starter trying custom_branding', async () => {
      const futureDate = new Date(Date.now() + 86400000 * 30).toISOString();
      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            id: 'sub-1', tenant_id: 'tenant-1', plan_id: 'plan-1',
            billing_cycle: 'monthly', status: 'ACTIVE',
            current_period_start: new Date().toISOString(),
            current_period_end: futureDate,
            plan_name: 'Starter Plan', plan_slug: 'starter',
            max_agreements_per_month: 25, max_users: 2,
            tenant_status: 'Active', tenant_deleted_at: null,
          }],
        })
        .mockResolvedValueOnce({ rows: [{ period_start: '2026-11-01', period_end: '2026-11-30' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ created_cnt: 0, completed_cnt: 0 }] })
        .mockResolvedValueOnce({ rows: [{ active_users: 1 }] })
        .mockResolvedValueOnce({ rows: [{ pending_invitations: 0 }] });

      await expect(
        service.assertFeatureAllowed('tenant-1', 'custom_branding', { role: 'Company Admin' }),
      ).rejects.toThrow(/not included/i);
    });

    it('allows business plan to use custom_branding', async () => {
      const futureDate = new Date(Date.now() + 86400000 * 30).toISOString();
      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            id: 'sub-1', tenant_id: 'tenant-1', plan_id: 'plan-1',
            billing_cycle: 'monthly', status: 'ACTIVE',
            current_period_start: new Date().toISOString(),
            current_period_end: futureDate,
            plan_name: 'Business Plan', plan_slug: 'business',
            max_agreements_per_month: 100, max_users: 5,
            tenant_status: 'Active', tenant_deleted_at: null,
          }],
        })
        .mockResolvedValueOnce({ rows: [{ period_start: '2026-11-01', period_end: '2026-11-30' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ created_cnt: 0, completed_cnt: 0 }] })
        .mockResolvedValueOnce({ rows: [{ active_users: 1 }] })
        .mockResolvedValueOnce({ rows: [{ pending_invitations: 0 }] });

      const ent = await service.assertFeatureAllowed('tenant-1', 'custom_branding', { role: 'Company Admin' });
      expect(ent.features.custom_branding).toBe(true);
    });

    it('throws SUBSCRIPTION_EXPIRED for expired subscription', async () => {
      const pastDate = new Date(Date.now() - 86400000).toISOString();
      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            id: 'sub-1', tenant_id: 'tenant-1', plan_id: 'plan-1',
            billing_cycle: 'monthly', status: 'EXPIRED',
            current_period_start: new Date(Date.now() - 86400000 * 31).toISOString(),
            current_period_end: pastDate,
            plan_name: 'Starter Plan', plan_slug: 'starter',
            max_agreements_per_month: 25, max_users: 2,
            tenant_status: 'Active', tenant_deleted_at: null,
          }],
        })
        .mockResolvedValueOnce({ rows: [{ period_start: '2026-11-01', period_end: '2026-11-30' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ created_cnt: 0, completed_cnt: 0 }] })
        .mockResolvedValueOnce({ rows: [{ active_users: 1 }] })
        .mockResolvedValueOnce({ rows: [{ pending_invitations: 0 }] });

      await expect(
        service.assertFeatureAllowed('tenant-1', 'standard_templates', { role: 'Company Admin' }),
      ).rejects.toThrow(/expired/i);
    });
  });

  describe('assertCanConsumeDocumentQuota', () => {
    it('allows Platform Owner without quota check', async () => {
      await expect(
        service.assertCanConsumeDocumentQuota(mockClient, 'tenant-1', { isPlatformOwner: true }),
      ).resolves.toBeUndefined();
      // Should not have made any queries
      expect(mockClient.query).not.toHaveBeenCalled();
    });

    it('throws DOCUMENT_QUOTA_EXCEEDED when quota is full', async () => {
      const futureDate = new Date(Date.now() + 86400000 * 30).toISOString();
      mockClient.query
        // Lock query
        .mockResolvedValueOnce({ rows: [{ id: 'tenant-1' }] })
        // Sub query (from getTenantEntitlements)
        .mockResolvedValueOnce({
          rows: [{
            id: 'sub-1', tenant_id: 'tenant-1', plan_id: 'plan-1',
            billing_cycle: 'monthly', status: 'ACTIVE',
            current_period_start: new Date().toISOString(),
            current_period_end: futureDate,
            plan_name: 'Starter Plan', plan_slug: 'starter',
            max_agreements_per_month: 25, max_users: 2,
            tenant_status: 'Active', tenant_deleted_at: null,
          }],
        })
        .mockResolvedValueOnce({ rows: [{ period_start: '2026-11-01', period_end: '2026-11-30' }] })
        .mockResolvedValueOnce({ rows: [{ agreements_created: 25, agreements_completed: 20 }] })
        .mockResolvedValueOnce({ rows: [{ created_cnt: 25, completed_cnt: 20 }] })
        .mockResolvedValueOnce({ rows: [{ active_users: 1 }] })
        .mockResolvedValueOnce({ rows: [{ pending_invitations: 0 }] })
        .mockResolvedValueOnce({ rows: [] }) // document_credit_wallets
        // INSERT usage_records
        .mockResolvedValueOnce({ rows: [] })
        // SELECT usage + actual
        .mockResolvedValueOnce({ rows: [{ recorded_created: 25, actual_created: 25 }] });

      await expect(
        service.assertCanConsumeDocumentQuota(mockClient, 'tenant-1', { role: 'Company Admin' }),
      ).rejects.toThrow(/document limit/i);
    });

    it('allows document creation when under quota', async () => {
      const futureDate = new Date(Date.now() + 86400000 * 30).toISOString();
      mockClient.query
        .mockResolvedValueOnce({ rows: [{ id: 'tenant-1' }] })
        .mockResolvedValueOnce({
          rows: [{
            id: 'sub-1', tenant_id: 'tenant-1', plan_id: 'plan-1',
            billing_cycle: 'monthly', status: 'ACTIVE',
            current_period_start: new Date().toISOString(),
            current_period_end: futureDate,
            plan_name: 'Business Plan', plan_slug: 'business',
            max_agreements_per_month: 100, max_users: 5,
            tenant_status: 'Active', tenant_deleted_at: null,
          }],
        })
        .mockResolvedValueOnce({ rows: [{ period_start: '2026-11-01', period_end: '2026-11-30' }] })
        .mockResolvedValueOnce({ rows: [{ agreements_created: 50, agreements_completed: 40 }] })
        .mockResolvedValueOnce({ rows: [{ created_cnt: 50, completed_cnt: 40 }] })
        .mockResolvedValueOnce({ rows: [{ active_users: 2 }] })
        .mockResolvedValueOnce({ rows: [{ pending_invitations: 0 }] })
        .mockResolvedValueOnce({ rows: [] }) // document_credit_wallets
        .mockResolvedValueOnce({ rows: [] }) // INSERT usage
        .mockResolvedValueOnce({ rows: [{ recorded_created: 50, actual_created: 50 }] });

      await expect(
        service.assertCanConsumeDocumentQuota(mockClient, 'tenant-1', { role: 'Company Admin' }),
      ).resolves.toBeUndefined();
    });
  });

  describe('assertCanAddOrActivateUser', () => {
    it('allows Platform Owner without seat check', async () => {
      await expect(
        service.assertCanAddOrActivateUser(mockClient, 'tenant-1', { user: { isPlatformOwner: true } }),
      ).resolves.toBeUndefined();
    });

    it('throws USER_LIMIT_EXCEEDED when at seat limit', async () => {
      const futureDate = new Date(Date.now() + 86400000 * 30).toISOString();
      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            id: 'sub-1', tenant_id: 'tenant-1', plan_id: 'plan-1',
            billing_cycle: 'monthly', status: 'ACTIVE',
            current_period_start: new Date().toISOString(),
            current_period_end: futureDate,
            plan_name: 'Starter Plan', plan_slug: 'starter',
            max_agreements_per_month: 25, max_users: 2,
            tenant_status: 'Active', tenant_deleted_at: null,
          }],
        })
        .mockResolvedValueOnce({ rows: [{ period_start: '2026-11-01', period_end: '2026-11-30' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ created_cnt: 0, completed_cnt: 0 }] })
        .mockResolvedValueOnce({ rows: [{ active_users: 2 }] })
        .mockResolvedValueOnce({ rows: [{ pending_invitations: 0 }] });

      await expect(
        service.assertCanAddOrActivateUser(mockClient, 'tenant-1', { user: { role: 'Company Admin' } }),
      ).rejects.toThrow(/member limit/i);
    });

    it('allows adding user when under seat limit', async () => {
      const futureDate = new Date(Date.now() + 86400000 * 30).toISOString();
      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            id: 'sub-1', tenant_id: 'tenant-1', plan_id: 'plan-1',
            billing_cycle: 'monthly', status: 'ACTIVE',
            current_period_start: new Date().toISOString(),
            current_period_end: futureDate,
            plan_name: 'Business Plan', plan_slug: 'business',
            max_agreements_per_month: 100, max_users: 5,
            tenant_status: 'Active', tenant_deleted_at: null,
          }],
        })
        .mockResolvedValueOnce({ rows: [{ period_start: '2026-11-01', period_end: '2026-11-30' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ created_cnt: 0, completed_cnt: 0 }] })
        .mockResolvedValueOnce({ rows: [{ active_users: 2 }] })
        .mockResolvedValueOnce({ rows: [{ pending_invitations: 1 }] });

      await expect(
        service.assertCanAddOrActivateUser(mockClient, 'tenant-1', { user: { role: 'Company Admin' } }),
      ).resolves.toBeUndefined();
    });

    it('includes pending invitations when option set', async () => {
      const futureDate = new Date(Date.now() + 86400000 * 30).toISOString();
      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            id: 'sub-1', tenant_id: 'tenant-1', plan_id: 'plan-1',
            billing_cycle: 'monthly', status: 'ACTIVE',
            current_period_start: new Date().toISOString(),
            current_period_end: futureDate,
            plan_name: 'Starter Plan', plan_slug: 'starter',
            max_agreements_per_month: 25, max_users: 2,
            tenant_status: 'Active', tenant_deleted_at: null,
          }],
        })
        .mockResolvedValueOnce({ rows: [{ period_start: '2026-11-01', period_end: '2026-11-30' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ created_cnt: 0, completed_cnt: 0 }] })
        .mockResolvedValueOnce({ rows: [{ active_users: 1 }] })
        .mockResolvedValueOnce({ rows: [{ pending_invitations: 1 }] });

      // 1 active + 1 pending = 2 = max_users → should throw
      await expect(
        service.assertCanAddOrActivateUser(mockClient, 'tenant-1', {
          user: { role: 'Company Admin' },
          includePendingInvites: true,
        }),
      ).rejects.toThrow(/member limit/i);
    });

    it('enterprise with unlimited users (-1) always allows', async () => {
      const futureDate = new Date(Date.now() + 86400000 * 30).toISOString();
      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            id: 'sub-1', tenant_id: 'tenant-1', plan_id: 'plan-1',
            billing_cycle: 'monthly', status: 'ACTIVE',
            current_period_start: new Date().toISOString(),
            current_period_end: futureDate,
            plan_name: 'Enterprise Plan', plan_slug: 'enterprise',
            max_agreements_per_month: -1, max_users: -1,
            tenant_status: 'Active', tenant_deleted_at: null,
          }],
        })
        .mockResolvedValueOnce({ rows: [{ period_start: '2026-11-01', period_end: '2026-11-30' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ created_cnt: 0, completed_cnt: 0 }] })
        .mockResolvedValueOnce({ rows: [{ active_users: 100 }] })
        .mockResolvedValueOnce({ rows: [{ pending_invitations: 50 }] });

      await expect(
        service.assertCanAddOrActivateUser(mockClient, 'tenant-1', {
          user: { role: 'Company Admin' },
          includePendingInvites: true,
        }),
      ).resolves.toBeUndefined();
    });
  });
});
