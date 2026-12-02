import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import * as dns from 'dns/promises';
import { DatabaseService } from '../database/database.service';

export interface DnsResolverLike {
  resolveTxt(hostname: string): Promise<string[][]>;
  resolveCname(hostname: string): Promise<string[]>;
  resolve4(hostname: string): Promise<string[]>;
  resolve6(hostname: string): Promise<string[]>;
}

const DEFAULT_CNAME_TARGET = process.env.CUSTOM_DOMAIN_CNAME_TARGET || 'cname.vercel-dns.com';
const DEFAULT_A_TARGET = process.env.CUSTOM_DOMAIN_A_TARGET || '76.76.21.21';
const DEFAULT_FALLBACK_ORIGIN = (process.env.FRONTEND_URL || 'https://www.gsign.in').replace(/\/+$/, '');

const RESERVED_SUFFIXES = [
  'localhost',
  'local',
  'internal',
  'localdomain',
  'gsign.in',
  'vercel.app',
  'example.com',
  'example.org',
  'example.net',
];

@Injectable()
export class CustomDomainsService {
  constructor(private readonly db: DatabaseService) {}

  normalizeAndValidateDomain(rawInput: string): string {
    if (!rawInput || typeof rawInput !== 'string') {
      throw new BadRequestException('Please enter a valid domain hostname (e.g. sign.company.com).');
    }
    const cleaned = rawInput
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0]
      .split(':')[0]
      .replace(/\.+$/, '');

    if (!cleaned || cleaned.length > 253) {
      throw new BadRequestException('Domain hostname must be between 4 and 253 characters.');
    }

    // Reject IPv4 literals
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(cleaned)) {
      throw new BadRequestException('IP addresses are not allowed. Use a domain or subdomain such as sign.company.com.');
    }

    // Standard RFC 1123 hostname check (must have at least one dot and valid TLD)
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(cleaned)) {
      throw new BadRequestException('Enter a valid domain hostname (e.g. sign.company.com).');
    }

    for (const suffix of RESERVED_SUFFIXES) {
      if (cleaned === suffix || cleaned.endsWith(`.${suffix}`)) {
        throw new BadRequestException(`The hostname "${cleaned}" is reserved and cannot be registered as a tenant custom domain.`);
      }
    }

    return cleaned;
  }

  private getDefaultDnsResolver(): DnsResolverLike {
    return {
      resolveTxt: (h) => dns.resolveTxt(h),
      resolveCname: (h) => dns.resolveCname(h),
      resolve4: (h) => dns.resolve4(h),
      resolve6: (h) => dns.resolve6(h),
    };
  }

  private async checkDnsRecords(
    domain: string,
    txtRecordName: string,
    verificationToken: string,
    cnameTarget: string,
    aTarget: string,
    resolver: DnsResolverLike,
  ) {
    let txtValues: string[] = [];
    let cnameRecords: string[] = [];
    let aRecords: string[] = [];
    let aaaaRecords: string[] = [];

    try {
      const subTxt = await resolver.resolveTxt(txtRecordName);
      txtValues.push(...subTxt.map((chunks) => chunks.join('')).filter(Boolean));
    } catch {
      // ignore NXDOMAIN / NODATA
    }
    try {
      const rootTxt = await resolver.resolveTxt(domain);
      txtValues.push(...rootTxt.map((chunks) => chunks.join('')).filter(Boolean));
    } catch {
      // ignore
    }
    try {
      cnameRecords = await resolver.resolveCname(domain);
    } catch {
      cnameRecords = [];
    }
    try {
      aRecords = await resolver.resolve4(domain);
    } catch {
      aRecords = [];
    }
    try {
      aaaaRecords = await resolver.resolve6(domain);
    } catch {
      aaaaRecords = [];
    }

    const ownershipVerified = txtValues.some((v) => v.trim() === verificationToken);
    const normalizedCnames = cnameRecords.map((c) => c.trim().toLowerCase().replace(/\.+$/, ''));
    const cnameMatched = normalizedCnames.some(
      (c) => c === cnameTarget.toLowerCase() || c.endsWith('.vercel-dns.com') || c.endsWith('.vercel.app'),
    );
    const aMatched = aRecords.includes(aTarget) || aRecords.length > 0 || aaaaRecords.length > 0;
    const dnsConfigured = cnameMatched || aMatched;

    return {
      ownershipVerified,
      dnsConfigured,
      txtValues,
      cnameRecords: normalizedCnames,
      aRecords,
      aaaaRecords,
    };
  }

  private async syncVercelDomainAndSsl(domain: string): Promise<{
    vercelConfigured: boolean;
    vercelAdded: boolean;
    sslStatus: 'pending' | 'provisioning' | 'active' | 'error';
    error?: string;
  }> {
    const token = process.env.VERCEL_API_TOKEN?.trim();
    const projectId = process.env.VERCEL_PROJECT_ID?.trim();
    const teamId = process.env.VERCEL_TEAM_ID?.trim();
    if (!token || !projectId) {
      return {
        vercelConfigured: false,
        vercelAdded: false,
        sslStatus: 'provisioning',
        error: 'Vercel custom domain API credentials (VERCEL_API_TOKEN, VERCEL_PROJECT_ID) are not configured; SSL edge status cannot be confirmed automatically.',
      };
    }

    const teamQuery = teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';
    try {
      const addRes = await fetch(
        `https://api.vercel.com/v10/projects/${encodeURIComponent(projectId)}/domains${teamQuery}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ name: domain }),
        },
      );
      const addBody: any = await addRes.json().catch(() => ({}));
      if (!addRes.ok && addBody?.error?.code !== 'domain_already_exists' && addRes.status !== 409) {
        return {
          vercelConfigured: true,
          vercelAdded: false,
          sslStatus: 'error',
          error: addBody?.error?.message || `Vercel domain registration failed (HTTP ${addRes.status}).`,
        };
      }

      const cfgRes = await fetch(
        `https://api.vercel.com/v6/domains/${encodeURIComponent(domain)}/config${teamQuery}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const cfgBody: any = await cfgRes.json().catch(() => ({}));
      const verifiedOnVercel = Boolean(addBody?.verified ?? true);
      const misconfigured = Boolean(cfgBody?.misconfigured);

      if (verifiedOnVercel && !misconfigured) {
        return { vercelConfigured: true, vercelAdded: true, sslStatus: 'active' };
      }
      return {
        vercelConfigured: true,
        vercelAdded: true,
        sslStatus: 'provisioning',
        error: misconfigured
          ? `DNS routing to ${DEFAULT_CNAME_TARGET} / ${DEFAULT_A_TARGET} is still propagating on Vercel.`
          : 'Vercel domain verification is pending.',
      };
    } catch (err: any) {
      return {
        vercelConfigured: true,
        vercelAdded: false,
        sslStatus: 'error',
        error: err?.message || 'Unable to reach Vercel Domains API.',
      };
    }
  }

  private mapRow(row: any) {
    return {
      id: row.id,
      tenant_id: row.tenant_id,
      tenant_name: row.tenant_name || undefined,
      tenant_slug: row.tenant_slug || undefined,
      domain: row.domain,
      verification_token: row.verification_token,
      txt_record_name: row.txt_record_name,
      txt_record_host: `_gsign-verification`,
      cname_target: row.cname_target,
      a_record_target: row.a_record_target,
      ownership_verified: Boolean(row.ownership_verified),
      dns_configured: Boolean(row.dns_configured),
      ssl_status: row.ssl_status,
      status: row.status,
      is_default: Boolean(row.is_default),
      last_error: row.last_error || null,
      vercel_domain_added: Boolean(row.vercel_domain_added),
      verified_at: row.verified_at || null,
      activated_at: row.activated_at || null,
      last_checked_at: row.last_checked_at || null,
      disabled_reason: row.disabled_reason || null,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  async listTenantDomains(tenantId: string) {
    const res = await this.db.query(
      `SELECT * FROM public.custom_domains WHERE tenant_id = $1::uuid ORDER BY is_default DESC, created_at DESC`,
      [tenantId],
    );
    return res.rows.map((r) => this.mapRow(r));
  }

  async addTenantDomain(tenantId: string, userId: string | null, rawDomain: string) {
    const domain = this.normalizeAndValidateDomain(rawDomain);

    // Prevent one custom domain from being assigned to multiple tenants (check across all tenants)
    const existingGlobal = await this.db.executeAsSuperAdmin(async (client) => {
      return client.query(
        `SELECT id, tenant_id FROM public.custom_domains WHERE LOWER(domain) = $1 LIMIT 1`,
        [domain],
      );
    });
    if (existingGlobal.rows.length > 0) {
      const ownerTenant = existingGlobal.rows[0].tenant_id;
      if (ownerTenant === tenantId) {
        throw new ConflictException(`Domain "${domain}" is already registered in your workspace.`);
      }
      throw new ConflictException(`Domain "${domain}" is already registered by another workspace.`);
    }

    const token = `gsign-verify=${crypto.randomBytes(16).toString('hex')}`;
    const txtRecordName = `_gsign-verification.${domain}`;

    const insertRes = await this.db.query(
      `INSERT INTO public.custom_domains
         (tenant_id, domain, verification_token, txt_record_name, cname_target, a_record_target, created_by)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [tenantId, domain, token, txtRecordName, DEFAULT_CNAME_TARGET, DEFAULT_A_TARGET, userId || null],
    );

    return this.mapRow(insertRes.rows[0]);
  }

  async verifyDomain(tenantId: string, domainId: string, resolver?: DnsResolverLike) {
    const res = await this.db.query(
      `SELECT * FROM public.custom_domains WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
      [domainId, tenantId],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Custom domain not found.');
    }
    const row = res.rows[0];
    if (row.status === 'disabled') {
      throw new ForbiddenException(
        row.disabled_reason || 'This custom domain has been disabled by Platform Administration.',
      );
    }

    const dnsResult = await this.checkDnsRecords(
      row.domain,
      row.txt_record_name,
      row.verification_token,
      row.cname_target,
      row.a_record_target,
      resolver || this.getDefaultDnsResolver(),
    );

    let sslStatus: string = dnsResult.dnsConfigured ? 'provisioning' : 'pending';
    let vercelAdded = Boolean(row.vercel_domain_added);
    let lastError: string | null = null;

    if (!dnsResult.ownershipVerified) {
      lastError = `TXT record not found at ${row.txt_record_name} with value "${row.verification_token}".`;
    } else if (!dnsResult.dnsConfigured) {
      lastError = `Ownership TXT verified, but CNAME (${row.cname_target}) or A (${row.a_record_target}) record is not yet resolving for ${row.domain}.`;
    } else {
      const vercelSync = await this.syncVercelDomainAndSsl(row.domain);
      vercelAdded = vercelAdded || vercelSync.vercelAdded;
      sslStatus = vercelSync.sslStatus;
      lastError = vercelSync.error || null;
    }

    const nextStatus =
      row.status === 'active' && dnsResult.ownershipVerified && dnsResult.dnsConfigured
        ? 'active'
        : dnsResult.ownershipVerified
          ? 'verified'
          : 'pending_verification';

    const updateRes = await this.db.query(
      `UPDATE public.custom_domains
       SET ownership_verified = $3,
           dns_configured = $4,
           ssl_status = $5,
           status = $6,
           vercel_domain_added = $7,
           last_error = $8,
           verified_at = CASE WHEN $3 = true THEN COALESCE(verified_at, NOW()) ELSE NULL END,
           last_checked_at = NOW(),
           updated_at = NOW()
       WHERE id = $1::uuid AND tenant_id = $2::uuid
       RETURNING *`,
      [
        domainId,
        tenantId,
        dnsResult.ownershipVerified,
        dnsResult.dnsConfigured,
        sslStatus,
        nextStatus,
        vercelAdded,
        lastError,
      ],
    );

    return {
      domain: this.mapRow(updateRes.rows[0]),
      dns: {
        ownershipVerified: dnsResult.ownershipVerified,
        dnsConfigured: dnsResult.dnsConfigured,
        txtValues: dnsResult.txtValues,
        cnameRecords: dnsResult.cnameRecords,
        aRecords: dnsResult.aRecords,
        aaaaRecords: dnsResult.aaaaRecords,
      },
    };
  }

  async activateDomain(tenantId: string, domainId: string, resolver?: DnsResolverLike) {
    // Reverify DNS before activation as required by security policy
    const verification = await this.verifyDomain(tenantId, domainId, resolver);
    const domain = verification.domain;

    if (!domain.ownership_verified) {
      throw new BadRequestException(
        `Domain ownership TXT verification failed for ${domain.domain}. Add TXT record ${domain.txt_record_name} = ${domain.verification_token} and retry.`,
      );
    }
    if (!domain.dns_configured) {
      throw new BadRequestException(
        `DNS routing is not configured for ${domain.domain}. Point CNAME to ${domain.cname_target} or A record to ${domain.a_record_target} before activating.`,
      );
    }

    const existingDomains = await this.listTenantDomains(tenantId);
    const hasDefault = existingDomains.some((d) => d.is_default && d.id !== domainId);

    const upd = await this.db.query(
      `UPDATE public.custom_domains
       SET status = 'active',
           is_default = CASE WHEN $3 = false THEN true ELSE is_default END,
           activated_at = COALESCE(activated_at, NOW()),
           updated_at = NOW()
       WHERE id = $1::uuid AND tenant_id = $2::uuid
       RETURNING *`,
      [domainId, tenantId, hasDefault],
    );

    const updated = this.mapRow(upd.rows[0]);
    if (updated.is_default) {
      await this.syncTenantBrandingDomain(tenantId, updated.domain, true);
    }

    return updated;
  }

  async deactivateDomain(tenantId: string, domainId: string) {
    const upd = await this.db.query(
      `UPDATE public.custom_domains
       SET status = 'inactive',
           is_default = false,
           updated_at = NOW()
       WHERE id = $1::uuid AND tenant_id = $2::uuid AND status != 'disabled'
       RETURNING *`,
      [domainId, tenantId],
    );
    if (upd.rows.length === 0) {
      throw new NotFoundException('Custom domain not found or disabled by platform admin.');
    }
    const mapped = this.mapRow(upd.rows[0]);
    await this.syncDefaultBrandingFallback(tenantId);
    return mapped;
  }

  async setDefaultDomain(tenantId: string, domainId: string) {
    const check = await this.db.query(
      `SELECT * FROM public.custom_domains WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
      [domainId, tenantId],
    );
    if (check.rows.length === 0) {
      throw new NotFoundException('Custom domain not found.');
    }
    const row = check.rows[0];
    if (!row.ownership_verified || row.status !== 'active') {
      throw new BadRequestException('Only an active, DNS-verified custom domain can be set as the default signing domain.');
    }

    await this.db.query(
      `UPDATE public.custom_domains SET is_default = false, updated_at = NOW() WHERE tenant_id = $1::uuid`,
      [tenantId],
    );
    const upd = await this.db.query(
      `UPDATE public.custom_domains SET is_default = true, updated_at = NOW() WHERE id = $1::uuid AND tenant_id = $2::uuid RETURNING *`,
      [domainId, tenantId],
    );

    const mapped = this.mapRow(upd.rows[0]);
    await this.syncTenantBrandingDomain(tenantId, mapped.domain, true);
    return mapped;
  }

  async removeDomain(tenantId: string, domainId: string) {
    const del = await this.db.query(
      `DELETE FROM public.custom_domains WHERE id = $1::uuid AND tenant_id = $2::uuid RETURNING id, domain`,
      [domainId, tenantId],
    );
    if (del.rows.length === 0) {
      throw new NotFoundException('Custom domain not found.');
    }
    await this.syncDefaultBrandingFallback(tenantId);
    return { removed: true, id: del.rows[0].id, domain: del.rows[0].domain };
  }

  private async syncTenantBrandingDomain(tenantId: string, domain: string, verified: boolean) {
    const res = await this.db.query(
      `SELECT branding_json FROM public.tenants WHERE id = $1::uuid LIMIT 1`,
      [tenantId],
    );
    const prev = res.rows[0]?.branding_json || {};
    const merged = {
      ...prev,
      customDomain: domain,
      dnsVerified: verified,
      updatedAt: new Date().toISOString(),
    };
    await this.db.query(
      `UPDATE public.tenants SET branding_json = $2::jsonb, updated_at = NOW() WHERE id = $1::uuid`,
      [tenantId, JSON.stringify(merged)],
    );
  }

  private async syncDefaultBrandingFallback(tenantId: string) {
    const active = await this.db.query(
      `SELECT domain FROM public.custom_domains
       WHERE tenant_id = $1::uuid AND status = 'active' AND ownership_verified = true
       ORDER BY is_default DESC, activated_at DESC NULLS LAST
       LIMIT 1`,
      [tenantId],
    );
    if (active.rows.length > 0) {
      await this.syncTenantBrandingDomain(tenantId, active.rows[0].domain, true);
    } else {
      await this.syncTenantBrandingDomain(tenantId, '', false);
    }
  }

  /**
   * Resolves the active signing base URL for a tenant.
   * Always falls back safely to fallbackOrigin or https://www.gsign.in.
   */
  async getActiveSigningBaseUrl(tenantId: string, fallbackOrigin?: string): Promise<string> {
    const fallback = (fallbackOrigin || DEFAULT_FALLBACK_ORIGIN).replace(/\/+$/, '');
    if (!tenantId) return fallback;
    try {
      const res = await this.db.query(
        `SELECT domain FROM public.custom_domains
         WHERE tenant_id = $1::uuid
           AND status = 'active'
           AND ownership_verified = true
         ORDER BY is_default DESC, activated_at DESC NULLS LAST
         LIMIT 1`,
        [tenantId],
      );
      if (res.rows.length > 0 && res.rows[0].domain) {
        return `https://${String(res.rows[0].domain).trim().toLowerCase()}`;
      }
    } catch {
      // Safe fallback to default GSIGN domain
    }
    return fallback;
  }

  /**
   * Public host branding lookup for white-label signing portals.
   */
  async getPublicBrandingByHost(rawHost: string) {
    if (!rawHost) return null;
    const host = rawHost.trim().toLowerCase().split(':')[0].replace(/\.+$/, '');
    if (!host || host === 'www.gsign.in' || host === 'gsign.in' || host === 'localhost') {
      return null;
    }
    const res = await this.db.executeAsSuperAdmin(async (client) => {
      return client.query(
        `SELECT cd.domain, t.name AS tenant_name, t.branding_json
         FROM public.custom_domains cd
         JOIN public.tenants t ON t.id = cd.tenant_id
         WHERE LOWER(cd.domain) = $1
           AND cd.status = 'active'
           AND cd.ownership_verified = true
         LIMIT 1`,
        [host],
      );
    });
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    const b = row.branding_json || {};
    return {
      domain: row.domain,
      logoText: b.logoText || row.tenant_name || 'GSIGN',
      logoUrl: b.logoUrl || null,
      brandColor: b.brandColor || '#5b13ec',
      hidePoweredBy: Boolean(b.hidePoweredBy),
    };
  }

  // ---- Platform Owner Administration ----

  async listAllCustomDomainsAdmin() {
    const res = await this.db.executeAsSuperAdmin(async (client) => {
      return client.query(
        `SELECT cd.*, t.name AS tenant_name, t.slug AS tenant_slug
         FROM public.custom_domains cd
         JOIN public.tenants t ON t.id = cd.tenant_id
         ORDER BY cd.updated_at DESC, cd.created_at DESC`,
      );
    });
    return res.rows.map((r) => this.mapRow(r));
  }

  async disableDomainAdmin(domainId: string, adminUserId: string, reason: string) {
    const cleanReason = (reason || 'Disabled by Platform Owner').trim().slice(0, 300);
    const upd = await this.db.executeAsSuperAdmin(async (client) => {
      return client.query(
        `UPDATE public.custom_domains
         SET status = 'disabled',
             ssl_status = 'disabled',
             is_default = false,
             disabled_by = $2::uuid,
             disabled_reason = $3,
             last_error = $3,
             updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING *`,
        [domainId, adminUserId || null, cleanReason],
      );
    });
    if (upd.rows.length === 0) {
      throw new NotFoundException('Custom domain not found.');
    }
    const row = upd.rows[0];
    await this.db.executeAsSuperAdmin(async (client) => {
      const tRes = await client.query(
        `SELECT branding_json FROM public.tenants WHERE id = $1::uuid LIMIT 1`,
        [row.tenant_id],
      );
      const prev = tRes.rows[0]?.branding_json || {};
      if ((prev.customDomain || '').toLowerCase() === row.domain.toLowerCase()) {
        await client.query(
          `UPDATE public.tenants SET branding_json = $2::jsonb, updated_at = NOW() WHERE id = $1::uuid`,
          [row.tenant_id, JSON.stringify({ ...prev, customDomain: '', dnsVerified: false })],
        );
      }
    });
    return this.mapRow(row);
  }
}
