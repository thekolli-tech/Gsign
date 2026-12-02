import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PlatformOpsService } from './platform-ops.service';
import { PlatformOwnerGuard } from '../common/guards/platform-owner.guard';

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function expectThrows(fn: () => Promise<unknown> | unknown, expectedClass: any, msg: string) {
  try {
    await fn();
    throw new Error(`Expected ${expectedClass.name} for: ${msg}`);
  } catch (err: any) {
    if (!(err instanceof expectedClass)) {
      throw new Error(`Expected ${expectedClass.name} but got ${err?.constructor?.name}: ${err?.message} (${msg})`);
    }
  }
}

async function runTests() {
  const adminActor = { userId: '00000000-0000-4000-8000-000000000001', email: 'owner@gsign.in' };
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const targetUserId = '22222222-2222-4222-8222-222222222222';

  // 1. PlatformOwnerGuard enforcement
  const guard = new PlatformOwnerGuard();
  const makeCtx = (user: any): any => ({
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  });
  assert(guard.canActivate(makeCtx({ isPlatformOwner: true })) === true, 'allows platform owner');
  expectThrows(() => guard.canActivate(makeCtx({ isPlatformOwner: false, role: 'Company Admin' })), ForbiddenException, 'blocks company admin');
  expectThrows(() => guard.canActivate(makeCtx({ isSuperAdmin: true, isPlatformOwner: false })), ForbiddenException, 'blocks non-owner super_admin');

  // 2. Mock DB for PlatformOpsService
  const auditLogs: any[] = [];
  const tenantState: any = { id: tenantId, name: 'Acme Corp', slug: 'acme', status: 'Active' };
  const userState: any = {
    id: targetUserId,
    email: 'alice@acme.com',
    full_name: 'Alice',
    status: 'Active',
    password_hash: 'SECRET_HASH_MUST_NOT_LEAK',
  };
  const subState: any = {
    id: 'sub-1',
    tenant_id: tenantId,
    status: 'ACTIVE',
    current_period_end: new Date(Date.now() + 86400000).toISOString(),
  };
  let sessionsRevokedCount = 0;

  const mockQuery = async (sql: string, params: any[] = []) => {
    const q = sql.trim();

    if (q.startsWith('INSERT INTO public.audit_logs')) {
      auditLogs.push({
        tenant_id: params[0],
        user_id: params[1],
        action: params[2],
        entity_type: params[3],
        entity_id: params[4],
        details_json: JSON.parse(params[5]),
      });
      return { rows: [] };
    }

    if (q.startsWith('UPDATE public.tenants')) {
      tenantState.status = params[1];
      return { rows: [{ ...tenantState }] };
    }

    if (q.startsWith('UPDATE public.user_sessions SET revoked_at = NOW()')) {
      sessionsRevokedCount += 1;
      return { rows: [], rowCount: 2 };
    }

    if (q.includes('FROM public.users u') && q.includes('LEFT JOIN public.tenant_memberships')) {
      return {
        rows: [
          {
            id: userState.id,
            email: userState.email,
            full_name: userState.full_name,
            status: userState.status,
            is_super_admin: false,
            tenant_id: tenantId,
            tenant_name: 'Acme Corp',
            role_name: 'Company Admin',
          },
        ],
      };
    }

    if (q.startsWith('UPDATE public.users')) {
      userState.status = params[1];
      return { rows: [{ id: userState.id, email: userState.email, full_name: userState.full_name, status: userState.status }] };
    }

    if (q.startsWith('SELECT id, email FROM public.users')) {
      return { rows: [{ id: userState.id, email: userState.email }] };
    }

    if (q.startsWith('SELECT * FROM public.tenant_subscriptions WHERE tenant_id')) {
      return { rows: [{ ...subState }] };
    }

    if (q.startsWith('UPDATE public.tenant_subscriptions')) {
      subState.status = params[1];
      return { rows: [{ ...subState }] };
    }

    if (q.includes('FROM public.audit_logs al')) {
      return { rows: auditLogs };
    }

    return { rows: [{ total: 1, active: 1, suspended: 0 }] };
  };

  const mockDb: any = {
    query: mockQuery,
    executeAsSuperAdmin: async (fn: any) => fn({ query: mockQuery }),
  };

  const ops = new PlatformOpsService(mockDb);

  // 3. Tenant suspension requires reason & records audit + revokes sessions
  await expectThrows(() => ops.updateTenantStatus(tenantId, 'Suspended', '', adminActor), BadRequestException, 'requires reason');
  const suspendedTenant = await ops.updateTenantStatus(tenantId, 'Suspended', 'Compliance hold', adminActor);
  assert(suspendedTenant.status === 'Suspended', 'tenant suspended');
  assert(sessionsRevokedCount === 1, 'tenant suspension revokes sessions');
  assert(auditLogs.some((a) => a.action === 'PLATFORM_TENANT_SUSPENDED' && a.details_json.reason === 'Compliance hold'), 'audit logged for tenant suspension');

  // 4. User list protects secrets, suspension & self-suspension guard
  const users = await ops.listUsers('alice');
  assert(users.length === 1 && !('password_hash' in users[0]), 'user list never exposes password_hash');
  await expectThrows(() => ops.updateUserStatus(adminActor.userId, 'Suspended', 'Self', adminActor), BadRequestException, 'prevents self-suspension');
  await ops.updateUserStatus(targetUserId, 'Suspended', 'Security review', adminActor);
  assert(userState.status === 'Suspended', 'user suspended');
  await ops.revokeUserSessions(targetUserId, 'Token rotation', adminActor);
  assert(auditLogs.some((a) => a.action === 'PLATFORM_USER_SESSIONS_REVOKED'), 'audit logged for session revocation');

  // 5. Subscription manual adjustment requires reason & records audit
  await expectThrows(
    () => ops.adjustSubscription(tenantId, { status: 'ACTIVE', extendDays: 14, reason: '' }, adminActor),
    BadRequestException,
    'subscription adjustment requires reason',
  );
  const adj = await ops.adjustSubscription(tenantId, { status: 'ACTIVE', extendDays: 14, reason: 'Grace period extension' }, adminActor);
  assert(adj.status === 'ACTIVE', 'subscription adjusted');
  assert(auditLogs.some((a) => a.action === 'PLATFORM_SUBSCRIPTION_ADJUSTED' && a.details_json.extend_days === 14), 'audit logged for subscription adjustment');

  // 6. Overview & Audit search
  const overview = await ops.getOverview();
  assert(overview.health.database === 'connected', 'overview health returned');
  const logs = await ops.searchAuditLogs();
  assert(logs.length >= 4, 'audit logs searchable');

  if (typeof describe !== 'function') {
    console.log('ALL PLATFORM OPS TESTS PASSED');
  }
}

if (typeof describe === 'function') {
  describe('PlatformOpsService', () => {
    it('passes all Platform Owner operations and guard tests', async () => {
      await runTests();
    });
  });
} else {
  runTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
