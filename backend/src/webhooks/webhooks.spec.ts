import { BadRequestException, NotFoundException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import * as crypto from 'crypto';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import { assertWebhookDestinationSafe, isPrivateOrReservedIp } from './ssrf-guard';
import { WebhooksController } from './webhooks.controller';
import {
  computeWebhookSignature,
  sanitizeWebhookData,
  WebhooksService,
} from './webhooks.service';

describe('Outbound Webhooks Module (Module 1)', () => {
  const tenantA = '11111111-1111-1111-1111-111111111111';
  const tenantB = '22222222-2222-2222-2222-222222222222';
  const testKey = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  beforeEach(() => {
    process.env.WEBHOOK_ENCRYPTION_KEY = testKey;
  });

  afterEach(() => {
    delete process.env.WEBHOOK_ENCRYPTION_KEY;
  });

  it('exposes subscription.activated and subscription.renewed and excludes document.deleted', () => {
    const controller = new WebhooksController(new WebhooksService());
    const catalog = controller.getEventsAndDocs();
    const names = catalog.events.map((e: any) => e.event);
    expect(names).toContain('subscription.activated');
    expect(names).toContain('subscription.renewed');
    expect(names).not.toContain('document.deleted');
  });

  it('enforces SubscriptionGuard and tenant context on WebhooksController', async () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, WebhooksController) || [];
    expect(guards).toContain(SubscriptionGuard);

    const controller = new WebhooksController(new WebhooksService());
    await expect(controller.listEndpoints(null)).rejects.toThrow(BadRequestException);
  });

  it('blocks SSRF targets including http, localhost, metadata, private IPs, and DNS rebinding', async () => {
    expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('10.0.0.5')).toBe(true);
    expect(isPrivateOrReservedIp('172.16.5.1')).toBe(true);
    expect(isPrivateOrReservedIp('192.168.1.1')).toBe(true);
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('::1')).toBe(true);
    expect(isPrivateOrReservedIp('8.8.8.8')).toBe(false);

    await expect(assertWebhookDestinationSafe('http://example.com/hook')).rejects.toThrow(BadRequestException);
    await expect(assertWebhookDestinationSafe('https://localhost/hook')).rejects.toThrow(BadRequestException);
    await expect(assertWebhookDestinationSafe('https://169.254.169.254/latest')).rejects.toThrow(BadRequestException);
    await expect(assertWebhookDestinationSafe('https://127.0.0.1:8443/hook')).rejects.toThrow(BadRequestException);

    // DNS rebinding check: public hostname resolving to internal IP
    const privateLookup = jest.fn(async () => [{ address: '10.20.30.40', family: 4 }]) as any;
    await expect(assertWebhookDestinationSafe('https://rebind.example.com/hook', privateLookup)).rejects.toThrow(
      BadRequestException,
    );

    const publicLookup = jest.fn(async () => [{ address: '93.184.216.34', family: 4 }]) as any;
    const parsed = await assertWebhookDestinationSafe('https://hooks.example.com/gsign', publicLookup);
    expect(parsed.url.hostname).toBe('hooks.example.com');
    expect(parsed.address).toBe('93.184.216.34');
  });

  it('creates endpoint with encrypted secret, lists without secret, and rotates secret', async () => {
    let storedCiphertext = '';
    const query = jest.fn(async (sql: string, params: any[]) => {
      if (sql.includes('INSERT INTO webhook_endpoints')) {
        storedCiphertext = params[4];
        return {
          rows: [
            {
              id: 'ep-1',
              tenant_id: tenantA,
              url: params[1],
              subscribed_events: params[3],
              secret_prefix: params[5],
              is_enabled: true,
            },
          ],
        };
      }
      if (sql.includes('FROM webhook_endpoints')) {
        return {
          rows: [
            {
              id: 'ep-1',
              tenant_id: tenantA,
              url: 'https://hooks.example.com/gsign',
              secret_prefix: 'whsec_test...',
              is_enabled: true,
            },
          ],
        };
      }
      if (sql.includes('UPDATE webhook_endpoints')) {
        return {
          rows: [
            {
              id: 'ep-1',
              tenant_id: tenantA,
              url: 'https://hooks.example.com/gsign',
              secret_prefix: params[3],
              is_enabled: true,
            },
          ],
        };
      }
      return { rows: [] };
    });

    const db = {
      executeWithTenantContext: jest.fn(async (_tid: string, fn: (c: any) => Promise<any>) => fn({ query })),
    } as any;
    const publicLookup = jest.fn(async () => [{ address: '93.184.216.34', family: 4 }]) as any;
    const svc = new WebhooksService(db, publicLookup);

    const created = await svc.createEndpoint(tenantA, 'user-1', {
      url: 'https://hooks.example.com/gsign',
      subscribed_events: ['agreement.created', 'agreement.completed'],
    });

    expect(created.signing_secret).toMatch(/^whsec_/);
    expect(storedCiphertext).not.toContain(created.signing_secret);
    expect(storedCiphertext.split('.')).toHaveLength(3);

    const listed = await svc.listEndpoints(tenantA);
    expect(listed[0].signing_secret).toBeUndefined();
    expect(listed[0].secret_ciphertext).toBeUndefined();

    const rotated = await svc.rotateSecret(tenantA, 'ep-1');
    expect(rotated.signing_secret).toMatch(/^whsec_/);
    expect(rotated.signing_secret).not.toBe(created.signing_secret);
  });

  it('enforces tenant isolation on endpoint deletion and delivery inspection', async () => {
    const query = jest.fn(async () => ({ rows: [] }));
    const db = {
      executeWithTenantContext: jest.fn(async (_tid: string, fn: (c: any) => Promise<any>) => fn({ query })),
    } as any;
    const svc = new WebhooksService(db);

    await expect(svc.deleteEndpoint(tenantB, 'ep-from-tenant-a')).rejects.toThrow(NotFoundException);
    expect(db.executeWithTenantContext).toHaveBeenCalledWith(tenantB, expect.any(Function));
  });

  it('generates valid HMAC-SHA256 signatures and sanitizes sensitive fields', () => {
    const sig = computeWebhookSignature('whsec_demo', 1700000000, '{"hello":"world"}');
    const expectedMac = crypto
      .createHmac('sha256', 'whsec_demo')
      .update('1700000000.{"hello":"world"}')
      .digest('hex');
    expect(sig).toBe(`t=1700000000,v1=${expectedMac}`);

    const clean = sanitizeWebhookData({
      agreement_number: 'AGR-2026-0001',
      otp: '123456',
      signing_url: 'https://secret.link',
      password: 'hidden',
      status: 'Completed',
    });
    expect(clean).toEqual({
      agreement_number: 'AGR-2026-0001',
      status: 'Completed',
    });
  });

  it('delivers signed webhook over mocked HTTP, prevents duplicates, and schedules retry on 500', async () => {
    const publicLookup = jest.fn(async () => [{ address: '93.184.216.34', family: 4 }]) as any;
    const okFetch = jest.fn(async () => ({
      status: 200,
      text: async () => '{"ok":true}',
    })) as any;

    const svcForEncrypt = new WebhooksService(undefined, publicLookup, okFetch);
    const cipher = (svcForEncrypt as any).encryptSecret('whsec_unit_test_secret');

    const tenantQuery = jest
      .fn()
      .mockResolvedValueOnce({
        rows: [{ id: 'ep-1', url: 'https://hooks.example.com/gsign', secret_ciphertext: cipher }],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'del-1',
            tenant_id: tenantA,
            endpoint_id: 'ep-1',
            event_id: 'evt_1',
            event_type: 'agreement.created',
            payload_json: { id: 'evt_1', type: 'agreement.created', data: { agreement_number: 'AGR-1' } },
            attempt_count: 0,
            max_attempts: 5,
          },
        ],
      });

    const superQuery = jest
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'del-1',
            tenant_id: tenantA,
            endpoint_id: 'ep-1',
            event_id: 'evt_1',
            event_type: 'agreement.created',
            payload_json: { id: 'evt_1', type: 'agreement.created', data: { agreement_number: 'AGR-1' } },
            attempt_count: 1,
            max_attempts: 5,
          },
        ],
      })
      .mockResolvedValue({ rows: [] });

    const db = {
      executeWithTenantContext: jest.fn(async (_tid: string, fn: (c: any) => Promise<any>) => fn({ query: tenantQuery })),
      executeAsSuperAdmin: jest.fn(async (fn: (c: any) => Promise<any>) => fn({ query: superQuery })),
    } as any;

    const svc = new WebhooksService(db, publicLookup, okFetch);
    const res = await svc.emitEvent(tenantA, 'agreement.created', { agreement_number: 'AGR-1' }, 'dedup-1');

    expect(res).toEqual({ queued: 1, delivered: 1, failed: 0 });
    expect(okFetch).toHaveBeenCalledTimes(1);
    const fetchOpts = okFetch.mock.calls[0][1];
    expect(fetchOpts.redirect).toBe('manual');
    expect(fetchOpts.headers['X-GSIGN-Event']).toBe('agreement.created');
    expect(fetchOpts.headers['X-GSIGN-Signature']).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);

    // Now test 500 failure -> schedules next_retry_at with exponential backoff
    const failFetch = jest.fn(async () => ({
      status: 503,
      text: async () => 'Upstream Unavailable',
    })) as any;
    const retryQuery = jest
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'del-fail-1',
            tenant_id: tenantA,
            endpoint_id: 'ep-1',
            event_id: 'evt_fail',
            event_type: 'agreement.sent',
            payload_json: { id: 'evt_fail', type: 'agreement.sent' },
            attempt_count: 1,
            max_attempts: 5,
            url: 'https://hooks.example.com/gsign',
            secret_ciphertext: cipher,
          },
        ],
      })
      .mockResolvedValue({ rows: [] });
    const retryDb = {
      executeAsSuperAdmin: jest.fn(async (fn: (c: any) => Promise<any>) => fn({ query: retryQuery })),
    } as any;
    const retrySvc = new WebhooksService(retryDb, publicLookup, failFetch);
    const sweep = await retrySvc.processRetryableDeliveries(10);

    expect(sweep).toEqual({ processed: 1, delivered: 0, failed: 1 });
    expect(retryQuery.mock.calls[0][0]).toContain('FOR UPDATE OF d SKIP LOCKED');
    // Update delivery status = failed and next_retry_at scheduled
    expect(retryQuery.mock.calls[1][1][1]).toBe('failed');
    expect(retryQuery.mock.calls[1][1][6]).toBeTruthy();
  });
});
