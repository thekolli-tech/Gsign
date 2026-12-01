import { BadRequestException } from '@nestjs/common';
import * as dns from 'dns';
import * as net from 'net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  if (!clean) return true;

  // Strip IPv6 zone index if present
  const zoneIdx = clean.indexOf('%');
  const bare = zoneIdx >= 0 ? clean.slice(0, zoneIdx) : clean;

  // Handle IPv4-mapped IPv6 (::ffff:127.0.0.1)
  if (bare.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(bare.slice(7));
  }

  if (net.isIPv4(bare)) {
    const parts = bare.split('.').map((p) => Number(p));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return true; // 127.0.0.0/8 (loopback)
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (net.isIPv6(bare)) {
    if (bare === '::' || bare === '::1') return true; // Unspecified / loopback
    if (bare.startsWith('fc') || bare.startsWith('fd')) return true; // ULA fc00::/7
    if (bare.startsWith('fe8') || bare.startsWith('fe9') || bare.startsWith('fea') || bare.startsWith('feb')) {
      return true; // Link-local fe80::/10
    }
    if (bare.startsWith('ff')) return true; // Multicast
    return false;
  }

  return true;
}

export function validateWebhookUrlSyntax(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL((rawUrl || '').trim());
  } catch {
    throw new BadRequestException('Webhook URL must be a valid URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new BadRequestException('Webhook URL must use HTTPS.');
  }

  if (parsed.username || parsed.password) {
    throw new BadRequestException('Webhook URL must not contain embedded credentials.');
  }

  if (parsed.port && parsed.port !== '443') {
    throw new BadRequestException('Webhook URL must use standard HTTPS port 443.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) {
    throw new BadRequestException('Webhook URL must include a valid hostname.');
  }

  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new BadRequestException('Webhook URL cannot target internal or localhost domains.');
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    throw new BadRequestException('Webhook URL cannot target private, loopback, or metadata IP addresses.');
  }

  return parsed;
}

export interface ValidatedWebhookDestination {
  url: URL;
  address: string;
  family: number;
}

export async function assertWebhookDestinationSafe(
  rawUrl: string,
  lookupFn: typeof dns.promises.lookup = dns.promises.lookup,
): Promise<ValidatedWebhookDestination> {
  const parsed = validateWebhookUrlSyntax(rawUrl);
  const host = parsed.hostname.replace(/^\[|\]$/g, '');

  const ipFamily = net.isIP(host);
  if (ipFamily) {
    if (isPrivateOrReservedIp(host)) {
      throw new BadRequestException('Blocked private or reserved IP destination.');
    }
    return { url: parsed, address: host, family: ipFamily };
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await lookupFn(host, { all: true });
  } catch {
    throw new BadRequestException('Webhook hostname could not be resolved via DNS.');
  }

  if (!addresses || addresses.length === 0) {
    throw new BadRequestException('Webhook hostname resolved to zero addresses.');
  }

  for (const entry of addresses) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new BadRequestException(
        'Webhook destination resolves to a private, loopback, or internal network address.',
      );
    }
  }

  return {
    url: parsed,
    address: addresses[0].address,
    family: addresses[0].family || (net.isIPv6(addresses[0].address) ? 6 : 4),
  };
}
