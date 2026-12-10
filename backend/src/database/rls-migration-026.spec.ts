import { Client } from 'pg';
import {
  cleanupSyntheticFixtures,
  createSyntheticTenantWithAdmin,
  verifySafeIntegrationTarget,
} from './test-db-guard';
import { EMBEDDED_MIGRATIONS } from './embedded-migrations';

describe('Migration 026 Idempotency, FORCE RLS & Foreign Key Constraints', () => {
  let adminClient: Client | null = null;
  let tenantAId = '';
  let tenantBId = '';

  beforeAll(async () => {
    const { adminDbUrl } = await verifySafeIntegrationTarget();
    adminClient = new Client({ connectionString: adminDbUrl });
    await adminClient.connect();

    const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const fxA = await createSyntheticTenantWithAdmin(adminClient, runId, 'mig026-a');
    const fxB = await createSyntheticTenantWithAdmin(adminClient, runId, 'mig026-b');
    tenantAId = fxA.tenantId;
    tenantBId = fxB.tenantId;
  });

  afterAll(async () => {
    await cleanupSyntheticFixtures(adminClient, { tenantIds: [tenantAId, tenantBId].filter(Boolean) });
    await adminClient?.end().catch(() => {});
  });

  it('executes 026_rls_fk_hardening.sql twice idempotently and enforces FORCE ROW LEVEL SECURITY on all 5 tables', async () => {
    const mig026 = EMBEDDED_MIGRATIONS.find((m) => m.version === '026_rls_fk_hardening.sql');
    expect(mig026).toBeDefined();

    await adminClient!.query(mig026!.sql);
    await adminClient!.query(mig026!.sql);

    const rlsRes = await adminClient!.query(
      `SELECT relname, relrowsecurity, relforcerowsecurity
       FROM pg_class
       WHERE relnamespace = 'public'::regnamespace
         AND relname = ANY($1::text[])
       ORDER BY relname ASC`,
      [['roles', 'company_registrations', 'ai_user_memories', 'agreement_builder_drafts', 'whatsapp_configs']],
    );

    expect(rlsRes.rows).toHaveLength(5);
    for (const row of rlsRes.rows) {
      expect(row.relrowsecurity).toBe(true);
      expect(row.relforcerowsecurity).toBe(true);
    }

    const fkRes = await adminClient!.query(
      `SELECT conname, confdeltype
       FROM pg_constraint
       WHERE conname = ANY($1::text[])`,
      [['fk_tenants_deleted_by', 'fk_company_registrations_plan', 'fk_pending_work_reminders_outbox']],
    );
    expect(fkRes.rows.length).toBeGreaterThanOrEqual(2);
    for (const fk of fkRes.rows) {
      expect(fk.confdeltype).toBe('n'); // ON DELETE SET NULL
    }
  });
});
