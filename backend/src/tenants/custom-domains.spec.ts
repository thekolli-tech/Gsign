import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { CustomDomainsService, DnsResolverLike } from './custom-domains.service';

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function expectThrows(fn: () => Promise<unknown>, expectedClass: any, msg: string) {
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
  const tenantA = '11111111-1111-4111-8111-111111111111';
  const tenantB = '22222222-2222-4222-8222-222222222222';
  const userA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const adminUser = '99999999-9999-4999-8999-999999999999';

  const domainsStore: any[] = [];
  const tenantsBranding: Record<string, any> = {
    [tenantA]: { logoText: 'Acme Corp', brandColor: '#0d9488' },
    [tenantB]: { logoText: 'Beta LLC', brandColor: '#5b13ec' },
  };

  const mockQuery = async (sql: string, params: any[] = []) => {
    const q = sql.trim();

    if (q.includes('FROM public.custom_domains WHERE LOWER(domain) = $1')) {
      const dom = String(params[0] || '').toLowerCase();
      return { rows: domainsStore.filter((d) => d.domain.toLowerCase() === dom) };
    }

    if (q.startsWith('INSERT INTO public.custom_domains')) {
      const [tenant_id, domain, verification_token, txt_record_name, cname_target, a_record_target, created_by] = params;
      const row = {
        id: `dom-${domainsStore.length + 1}`,
        tenant_id,
        domain,
        verification_token,
        txt_record_name,
        cname_target,
        a_record_target,
        ownership_verified: false,
        dns_configured: false,
        ssl_status: 'pending',
        status: 'pending_verification',
        is_default: false,
        last_error: null,
        vercel_domain_added: false,
        verified_at: null,
        activated_at: null,
        last_checked_at: null,
        disabled_by: null,
        disabled_reason: null,
        created_by,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      domainsStore.push(row);
      return { rows: [row] };
    }

    if (q.includes('FROM public.custom_domains WHERE tenant_id = $1::uuid ORDER BY')) {
      return { rows: domainsStore.filter((d) => d.tenant_id === params[0]) };
    }

    if (q.includes('FROM public.custom_domains WHERE id = $1::uuid AND tenant_id = $2::uuid')) {
      return { rows: domainsStore.filter((d) => d.id === params[0] && d.tenant_id === params[1]) };
    }

    if (q.includes('SET ownership_verified = $3')) {
      const [id, tenantId, ownership_verified, dns_configured, ssl_status, status, vercel_domain_added, last_error] = params;
      const row = domainsStore.find((d) => d.id === id && d.tenant_id === tenantId);
      if (!row) return { rows: [] };
      row.ownership_verified = ownership_verified;
      row.dns_configured = dns_configured;
      row.ssl_status = ssl_status;
      row.status = status;
      row.vercel_domain_added = vercel_domain_added;
      row.last_error = last_error;
      if (ownership_verified && !row.verified_at) row.verified_at = new Date().toISOString();
      row.last_checked_at = new Date().toISOString();
      return { rows: [row] };
    }

    if (q.includes("SET status = 'active'")) {
      const [id, tenantId, hasDefault] = params;
      const row = domainsStore.find((d) => d.id === id && d.tenant_id === tenantId);
      if (!row) return { rows: [] };
      row.status = 'active';
      if (!hasDefault) row.is_default = true;
      row.activated_at = row.activated_at || new Date().toISOString();
      return { rows: [row] };
    }

    if (q.includes("SET status = 'inactive'")) {
      const [id, tenantId] = params;
      const row = domainsStore.find((d) => d.id === id && d.tenant_id === tenantId && d.status !== 'disabled');
      if (!row) return { rows: [] };
      row.status = 'inactive';
      row.is_default = false;
      return { rows: [row] };
    }

    if (q.includes('SET is_default = false') && q.includes('WHERE tenant_id = $1::uuid')) {
      domainsStore.filter((d) => d.tenant_id === params[0]).forEach((d) => (d.is_default = false));
      return { rows: [] };
    }

    if (q.includes('SET is_default = true')) {
      const row = domainsStore.find((d) => d.id === params[0] && d.tenant_id === params[1]);
      if (!row) return { rows: [] };
      row.is_default = true;
      return { rows: [row] };
    }

    if (q.startsWith('DELETE FROM public.custom_domains')) {
      const idx = domainsStore.findIndex((d) => d.id === params[0] && d.tenant_id === params[1]);
      if (idx === -1) return { rows: [] };
      const [removed] = domainsStore.splice(idx, 1);
      return { rows: [{ id: removed.id, domain: removed.domain }] };
    }

    if (q.includes('SELECT domain FROM public.custom_domains')) {
      const active = domainsStore
        .filter((d) => d.tenant_id === params[0] && d.status === 'active' && d.ownership_verified)
        .sort((a, b) => Number(b.is_default) - Number(a.is_default));
      return { rows: active.slice(0, 1) };
    }

    if (q.includes('SELECT branding_json FROM public.tenants')) {
      return { rows: [{ branding_json: tenantsBranding[params[0]] || {} }] };
    }

    if (q.startsWith('UPDATE public.tenants SET branding_json')) {
      tenantsBranding[params[0]] = JSON.parse(params[1]);
      return { rows: [] };
    }

    if (q.includes('JOIN public.tenants t ON t.id = cd.tenant_id') && q.includes('LOWER(cd.domain) = $1')) {
      const host = String(params[0] || '').toLowerCase();
      const row = domainsStore.find(
        (d) => d.domain.toLowerCase() === host && d.status === 'active' && d.ownership_verified,
      );
      if (!row) return { rows: [] };
      return {
        rows: [
          {
            domain: row.domain,
            tenant_name: 'Acme Corp',
            branding_json: tenantsBranding[row.tenant_id],
          },
        ],
      };
    }

    if (q.includes('JOIN public.tenants t ON t.id = cd.tenant_id')) {
      return {
        rows: domainsStore.map((d) => ({
          ...d,
          tenant_name: d.tenant_id === tenantA ? 'Acme Corp' : 'Beta LLC',
          tenant_slug: d.tenant_id === tenantA ? 'acme' : 'beta',
        })),
      };
    }

    if (q.includes("SET status = 'disabled'")) {
      const [id, disabledBy, reason] = params;
      const row = domainsStore.find((d) => d.id === id);
      if (!row) return { rows: [] };
      row.status = 'disabled';
      row.ssl_status = 'disabled';
      row.is_default = false;
      row.disabled_by = disabledBy;
      row.disabled_reason = reason;
      row.last_error = reason;
      return { rows: [row] };
    }

    return { rows: [] };
  };

  const mockDb: any = {
    query: mockQuery,
    executeAsSuperAdmin: async (fn: any) => fn({ query: mockQuery }),
  };

  const service = new CustomDomainsService(mockDb);

  // 1. Domain validation & unsafe hostnames
  assert(service.normalizeAndValidateDomain('https://Sign.Company.com/') === 'sign.company.com', 'normalizes URL to hostname');
  await expectThrows(async () => service.normalizeAndValidateDomain('localhost'), BadRequestException, 'rejects localhost');
  await expectThrows(async () => service.normalizeAndValidateDomain('127.0.0.1'), BadRequestException, 'rejects IPv4');
  await expectThrows(async () => service.normalizeAndValidateDomain('evil.gsign.in'), BadRequestException, 'rejects reserved gsign.in');
  await expectThrows(async () => service.normalizeAndValidateDomain('app.vercel.app'), BadRequestException, 'rejects vercel.app');
  await expectThrows(async () => service.normalizeAndValidateDomain('not a domain!'), BadRequestException, 'rejects invalid syntax');

  // 2. Register domain & cross-tenant collision prevention
  const reg = await service.addTenantDomain(tenantA, userA, 'sign.acme.com');
  assert(reg.domain === 'sign.acme.com', 'registered domain');
  assert(reg.verification_token.startsWith('gsign-verify='), 'generated TXT token');
  assert(reg.txt_record_name === '_gsign-verification.sign.acme.com', 'generated TXT record name');
  await expectThrows(() => service.addTenantDomain(tenantB, userA, 'sign.acme.com'), ConflictException, 'blocks cross-tenant duplicate domain');

  // 3. DNS verification failure when TXT is missing
  const failingDns: DnsResolverLike = {
    resolveTxt: async () => [],
    resolveCname: async () => [],
    resolve4: async () => [],
    resolve6: async () => [],
  };
  const failVerify = await service.verifyDomain(tenantA, reg.id, failingDns);
  assert(failVerify.domain.ownership_verified === false, 'ownership false on missing TXT');
  await expectThrows(() => service.activateDomain(tenantA, reg.id, failingDns), BadRequestException, 'blocks activation without TXT/DNS');

  // 4. DNS verification & activation success with mocked DNS
  const passingDns: DnsResolverLike = {
    resolveTxt: async (host) => (host === reg.txt_record_name ? [[reg.verification_token]] : []),
    resolveCname: async (host) => (host === 'sign.acme.com' ? ['cname.vercel-dns.com'] : []),
    resolve4: async () => [],
    resolve6: async () => [],
  };
  const activated = await service.activateDomain(tenantA, reg.id, passingDns);
  assert(activated.status === 'active' && activated.ownership_verified === true && activated.dns_configured === true, 'activates when TXT + CNAME resolve');
  assert(activated.is_default === true, 'first active domain becomes default');

  // 5. Signing link base URL uses custom domain & falls back safely for other tenants / after removal
  const urlA = await service.getActiveSigningBaseUrl(tenantA, 'https://www.gsign.in');
  const urlB = await service.getActiveSigningBaseUrl(tenantB, 'https://www.gsign.in');
  assert(urlA === 'https://sign.acme.com', 'uses custom domain for tenant A');
  assert(urlB === 'https://www.gsign.in', 'falls back to default domain for tenant B');

  // 6. Public white-label branding lookup
  const pubBranding = await service.getPublicBrandingByHost('sign.acme.com');
  assert(pubBranding?.logoText === 'Acme Corp' && pubBranding?.brandColor === '#0d9488', 'returns safe public white-label branding');
  assert((await service.getPublicBrandingByHost('www.gsign.in')) === null, 'does not override default gsign host');

  // 7. Platform Owner disable & tenant isolation
  const adminList = await service.listAllCustomDomainsAdmin();
  assert(adminList.length === 1 && adminList[0].tenant_name === 'Acme Corp', 'admin lists all custom domains');
  const disabled = await service.disableDomainAdmin(reg.id, adminUser, 'Abuse policy');
  assert(disabled.status === 'disabled' && disabled.is_default === false, 'platform owner can disable domain');
  await expectThrows(() => service.verifyDomain(tenantA, reg.id, passingDns), ForbiddenException, 'tenant cannot verify disabled domain');
  const fallbackAfterDisable = await service.getActiveSigningBaseUrl(tenantA, 'https://www.gsign.in');
  assert(fallbackAfterDisable === 'https://www.gsign.in', 'falls back safely after domain disabled');

  // 8. Removal preserves fallback
  const removed = await service.removeDomain(tenantA, reg.id);
  assert(removed.removed === true, 'removes custom domain');
  assert((await service.getActiveSigningBaseUrl(tenantA)) === 'https://www.gsign.in', 'safe fallback after removal');

  if (typeof describe !== 'function') {
    console.log('ALL CUSTOM DOMAINS TESTS PASSED');
  }
}

if (typeof describe === 'function') {
  describe('CustomDomainsService', () => {
    it('passes all custom domain validation, DNS, signing link, and admin tests', async () => {
      await runTests();
    });
  });
} else {
  runTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
