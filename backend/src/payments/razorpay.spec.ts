import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { createCheckoutAccessToken, verifyCheckoutAccessToken } from './checkout-token.util';
import { RazorpayPaymentAdapter, resolveRazorpayConfig } from './payment-provider.adapter';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

describe('Phase 6C.1 & 6C.3 — Native Razorpay Adapter, Checkout Verification, Refunds & Mode Security', () => {
  const origEnv = { ...process.env };
  const origFetch = global.fetch;
  const regId = '11111111-1111-4111-8111-111111111111';
  const tenantId = '33333333-3333-4333-8333-333333333333';
  const subId = '44444444-4444-4444-8444-444444444444';
  const payId = '55555555-5555-4555-8555-555555555555';

  beforeEach(() => {
    process.env.RAZORPAY_MODE = 'test';
    process.env.RAZORPAY_KEY_ID = 'rzp_test_1234567890';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_abc';
    process.env.RAZORPAY_WEBHOOK_SECRET_TEST = 'rzp_wh_secret_xyz';
    delete process.env.RAZORPAY_WEBHOOK_SECRET_LIVE;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    delete process.env.RAZORPAY_REQUIRE_WEBHOOK_ONLY;
    delete process.env.CHECKOUT_TOKEN_SECRET;
    delete process.env.SESSION_SECRET;
  });

  afterEach(() => {
    global.fetch = origFetch;
  });

  afterAll(() => {
    process.env = origEnv;
    global.fetch = origFetch;
  });

  function createService(queryImpl: jest.Mock) {
    const db = {
      executeAsSuperAdmin: jest.fn(async (fn: (client: any) => Promise<any>) => fn({ query: queryImpl })),
    } as any;
    const redis = {
      incr: jest.fn().mockResolvedValue(1),
      expire: jest.fn().mockResolvedValue(1),
    } as any;
    return new PaymentsService(db, redis);
  }

  function signWebhook(raw: string, secret = 'rzp_wh_secret_xyz'): string {
    return crypto.createHmac('sha256', secret).update(raw).digest('hex');
  }

  function signCheckout(orderId: string, paymentId: string, secret = 'rzp_test_secret_abc'): string {
    return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  }

  it('enforces RAZORPAY_MODE strictly for Test/Live keys and rejects missing/mismatched configs', async () => {
    // 1. Test key in Test mode -> OK
    expect(resolveRazorpayConfig().mode).toBe('test');

    // 2. Live key in Live mode -> OK (requires RAZORPAY_WEBHOOK_SECRET_LIVE)
    process.env.RAZORPAY_MODE = 'live';
    process.env.RAZORPAY_KEY_ID = 'rzp_live_9876543210';
    process.env.RAZORPAY_WEBHOOK_SECRET_LIVE = 'rzp_wh_live_secret';
    expect(resolveRazorpayConfig().mode).toBe('live');

    // 3. Test key in Live mode -> Rejected
    process.env.RAZORPAY_MODE = 'live';
    process.env.RAZORPAY_KEY_ID = 'rzp_test_1234567890';
    expect(() => resolveRazorpayConfig()).toThrow(/RAZORPAY_MODE=live requires an rzp_live_/i);

    // 4. Live key in Test mode -> Rejected
    process.env.RAZORPAY_MODE = 'test';
    process.env.RAZORPAY_KEY_ID = 'rzp_live_9876543210';
    expect(() => resolveRazorpayConfig()).toThrow(/RAZORPAY_MODE=test requires an rzp_test_/i);

    // 5. Missing or invalid RAZORPAY_MODE -> Rejected
    delete process.env.RAZORPAY_MODE;
    expect(() => resolveRazorpayConfig()).toThrow(/RAZORPAY_MODE must be explicitly configured/i);
    process.env.RAZORPAY_MODE = 'staging';
    expect(() => resolveRazorpayConfig()).toThrow(/RAZORPAY_MODE must be explicitly configured/i);
  });

  it('fails closed in production when CHECKOUT_TOKEN_SECRET and SESSION_SECRET are missing', () => {
    process.env.NODE_ENV = 'production';
    expect(() => createCheckoutAccessToken(regId, 'admin@acme.in')).toThrow(
      /CHECKOUT_TOKEN_SECRET or SESSION_SECRET must be configured in production/i,
    );
    expect(() => verifyCheckoutAccessToken('abc.def')).toThrow(
      /CHECKOUT_TOKEN_SECRET or SESSION_SECRET must be configured in production/i,
    );
    process.env.NODE_ENV = 'test';
  });

  it('creates Razorpay server-side order via Orders API in paise', async () => {
    global.fetch = jest.fn(async (url: any, init: any) => {
      expect(String(url)).toBe('https://api.razorpay.com/v1/orders');
      const body = JSON.parse(init.body);
      expect(body.amount).toBe(249900);
      expect(body.currency).toBe('INR');
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: 'order_RzpTest001', amount: 249900, currency: 'INR' }),
      } as any;
    }) as any;

    const adapter = new RazorpayPaymentAdapter();
    const session = await adapter.createCheckoutSession({
      checkoutReference: 'CHK-2026-RZP1',
      amountInr: 2499,
      currency: 'INR',
      tenantId,
      planName: 'Growth',
      billingCycle: 'monthly',
    });
    expect(session.provider).toBe('RAZORPAY');
    expect(session.gatewayOrderId).toBe('order_RzpTest001');
    expect(session.gatewayMode).toBe('test');
  });

  it('verifies captured payment via Payments API and rejects authorized-only, mismatched, or unavailable API', async () => {
    const token = createCheckoutAccessToken(regId, 'admin@acme.in');
    const orderId = 'order_RzpOrder123';
    const paymentId = 'pay_RzpPay456';
    const validSig = signCheckout(orderId, paymentId);

    const makeBaseQuery = (status = 'PAYMENT_PENDING', replayExists = false) =>
      jest.fn(async (sql: string) => {
        if (sql.includes('FROM payments p')) {
          return {
            rows: [{
              id: payId,
              tenant_id: tenantId,
              subscription_id: subId,
              registration_id: regId,
              checkout_reference: 'CHK-2026-RZP2',
              amount: 2499,
              currency: 'INR',
              provider: 'RAZORPAY',
              provider_transaction_id: orderId,
              status,
              metadata: { plan_name: 'Growth', billing_cycle: 'monthly', razorpay_order_id: orderId },
              admin_email: 'admin@acme.in',
              business_email: 'admin@acme.in',
            }],
          };
        }
        if (sql.includes('FROM payments') && sql.includes('provider_transaction_id = $1')) {
          return { rows: replayExists ? [{ id: 'other-pay-id' }] : [] };
        }
        return { rows: [] };
      });

    // 1. Tampered signature -> Unauthorized
    await expect(
      createService(makeBaseQuery()).verifyRazorpayCheckout({
        checkout_reference: 'CHK-2026-RZP2',
        admin_email: 'admin@acme.in',
        checkout_access_token: token,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: '0'.repeat(64),
      }),
    ).rejects.toThrow(UnauthorizedException);

    // 2. Incorrect order ID -> BadRequest
    await expect(
      createService(makeBaseQuery()).verifyRazorpayCheckout({
        checkout_reference: 'CHK-2026-RZP2',
        admin_email: 'admin@acme.in',
        checkout_access_token: token,
        razorpay_order_id: 'order_WRONG',
        razorpay_payment_id: paymentId,
        razorpay_signature: signCheckout('order_WRONG', paymentId),
      }),
    ).rejects.toThrow(BadRequestException);

    // 3. Already-used payment ID -> Conflict
    await expect(
      createService(makeBaseQuery('PAYMENT_PENDING', true)).verifyRazorpayCheckout({
        checkout_reference: 'CHK-2026-RZP2',
        admin_email: 'admin@acme.in',
        checkout_access_token: token,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      }),
    ).rejects.toThrow(ConflictException);

    // 4. Razorpay API unavailable -> BadGateway (does NOT activate)
    global.fetch = jest.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }) as any) as any;
    const qApiDown = makeBaseQuery();
    await expect(
      createService(qApiDown).verifyRazorpayCheckout({
        checkout_reference: 'CHK-2026-RZP2',
        admin_email: 'admin@acme.in',
        checkout_access_token: token,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      }),
    ).rejects.toThrow(BadGatewayException);
    expect(qApiDown.mock.calls.some(([s]) => String(s).includes('UPDATE tenant_subscriptions'))).toBe(false);

    // 5. Payments API returns wrong order_id -> BadRequest
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ id: paymentId, order_id: 'order_OTHER', amount: 249900, currency: 'INR', status: 'captured' }),
    }) as any) as any;
    await expect(
      createService(makeBaseQuery()).verifyRazorpayCheckout({
        checkout_reference: 'CHK-2026-RZP2',
        admin_email: 'admin@acme.in',
        checkout_access_token: token,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      }),
    ).rejects.toThrow(/does not belong to the expected order/i);

    // 6. Payments API returns amount mismatch -> BadRequest
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ id: paymentId, order_id: orderId, amount: 100, currency: 'INR', status: 'captured' }),
    }) as any) as any;
    await expect(
      createService(makeBaseQuery()).verifyRazorpayCheckout({
        checkout_reference: 'CHK-2026-RZP2',
        admin_email: 'admin@acme.in',
        checkout_access_token: token,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      }),
    ).rejects.toThrow(/amount mismatch/i);

    // 7. Payments API returns currency mismatch -> BadRequest
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ id: paymentId, order_id: orderId, amount: 249900, currency: 'USD', status: 'captured' }),
    }) as any) as any;
    await expect(
      createService(makeBaseQuery()).verifyRazorpayCheckout({
        checkout_reference: 'CHK-2026-RZP2',
        admin_email: 'admin@acme.in',
        checkout_access_token: token,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      }),
    ).rejects.toThrow(/currency mismatch/i);

    // 8. Authorized-only (uncaptured) -> PAYMENT_PROCESSING, does NOT activate subscription
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ id: paymentId, order_id: orderId, amount: 249900, currency: 'INR', status: 'authorized' }),
    }) as any) as any;
    const qAuth = makeBaseQuery();
    const authRes: any = await createService(qAuth).verifyRazorpayCheckout({
      checkout_reference: 'CHK-2026-RZP2',
      admin_email: 'admin@acme.in',
      checkout_access_token: token,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: validSig,
    });
    expect(authRes.status).toBe('PAYMENT_PROCESSING');
    expect(authRes.awaiting_capture).toBe(true);
    expect(qAuth.mock.calls.some(([s]) => String(s).includes('UPDATE tenant_subscriptions'))).toBe(false);

    // 9. Captured payment -> PAYMENT_COMPLETED & activates subscription
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ id: paymentId, order_id: orderId, amount: 249900, currency: 'INR', status: 'captured' }),
    }) as any) as any;
    const qCap = makeBaseQuery();
    const capRes: any = await createService(qCap).verifyRazorpayCheckout({
      checkout_reference: 'CHK-2026-RZP2',
      admin_email: 'admin@acme.in',
      checkout_access_token: token,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: validSig,
    });
    expect(capRes.status).toBe('PAYMENT_COMPLETED');
    expect(qCap.mock.calls.some(([s]) => String(s).includes('UPDATE tenant_subscriptions'))).toBe(true);

    // 10. Duplicate verification -> idempotent already_completed
    const dupRes: any = await createService(makeBaseQuery('PAYMENT_COMPLETED')).verifyRazorpayCheckout({
      checkout_reference: 'CHK-2026-RZP2',
      admin_email: 'admin@acme.in',
      checkout_access_token: token,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: validSig,
    });
    expect(dupRes.already_completed).toBe(true);
  });

  it('requires rawBody on Razorpay webhook controller endpoint', async () => {
    const controller = new PaymentsController(createService(jest.fn()));
    await expect(controller.handleRazorpayWebhook({} as any, 'sig', 'evt_1')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('handles full, multiple partial, failed, duplicate, excess, and older-subscription refunds safely', async () => {
    let currentStatus = 'PAYMENT_COMPLETED';
    let currentMeta: any = {
      plan_name: 'Growth',
      billing_cycle: 'monthly',
      razorpay_order_id: 'order_200',
      razorpay_payment_id: 'pay_200',
      processed_razorpay_events: [],
      refunds: {},
      refunded_amount_paise: 0,
    };
    let newerCompletedExists = false;
    let subscriptionSuspended = false;
    let invoiceRefunded = false;

    const query = jest.fn(async (sql: string, params?: any[]) => {
      if (sql.includes('FROM payments p') && sql.includes('FOR UPDATE')) {
        return {
          rows: [{
            id: payId,
            tenant_id: tenantId,
            subscription_id: subId,
            registration_id: regId,
            checkout_reference: 'CHK-2026-REF1',
            amount: 1000, // 100000 paise
            currency: 'INR',
            provider: 'RAZORPAY',
            provider_transaction_id: 'pay_200',
            status: currentStatus,
            metadata: currentMeta,
            verified_at: '2026-03-01T00:00:00Z',
            created_at: '2026-03-01T00:00:00Z',
          }],
        };
      }
      if (sql.includes("status IN ('PAYMENT_COMPLETED', 'COMPLETED')") && sql.includes('COALESCE(verified_at, created_at) >')) {
        return { rows: newerCompletedExists ? [{ id: 'newer-pay-id' }] : [] };
      }
      if (sql.includes("SET status = 'PAYMENT_REFUNDED'")) {
        currentStatus = 'PAYMENT_REFUNDED';
        currentMeta = { ...currentMeta, ...JSON.parse(params?.[1] || '{}') };
      } else if (sql.includes('UPDATE payments') && params?.[1]) {
        currentMeta = { ...currentMeta, ...JSON.parse(params[1]) };
      } else if (sql.includes("UPDATE invoices SET status = 'REFUNDED'")) {
        invoiceRefunded = true;
      } else if (sql.includes("SET status = 'SUSPENDED'")) {
        subscriptionSuspended = true;
      }
      return { rows: [] };
    });

    const service = createService(query);

    // 1. refund.created -> does NOT increment refunded_amount_paise
    const rCreated = JSON.stringify({
      event: 'refund.created',
      created_at: 1,
      payload: { refund: { entity: { id: 'rfnd_1', payment_id: 'pay_200', amount: 40000 } } },
    });
    const resCreated: any = await service.handleRazorpayWebhook(Buffer.from(rCreated), signWebhook(rCreated), 'evt_rc_1');
    expect(resCreated.refunded_amount_paise).toBe(0);
    expect(currentStatus).toBe('PAYMENT_COMPLETED');

    // 2. refund.failed -> does NOT increment refunded_amount_paise
    const rFailed = JSON.stringify({
      event: 'refund.failed',
      created_at: 2,
      payload: { refund: { entity: { id: 'rfnd_fail', payment_id: 'pay_200', amount: 40000 } } },
    });
    const resFailed: any = await service.handleRazorpayWebhook(Buffer.from(rFailed), signWebhook(rFailed), 'evt_rf_1');
    expect(resFailed.refunded_amount_paise).toBe(0);

    // 3. Partial refund #1 (40000 paise) -> keeps PAYMENT_COMPLETED & active subscription
    const rPart1 = JSON.stringify({
      event: 'refund.processed',
      created_at: 3,
      payload: { refund: { entity: { id: 'rfnd_1', payment_id: 'pay_200', amount: 40000 } } },
    });
    const resPart1: any = await service.handleRazorpayWebhook(Buffer.from(rPart1), signWebhook(rPart1), 'evt_rp_1');
    expect(resPart1.refunded_amount_paise).toBe(40000);
    expect(currentStatus).toBe('PAYMENT_COMPLETED');
    expect(subscriptionSuspended).toBe(false);

    // 4. Duplicate refund webhook (different event ID, same refund ID) -> idempotent
    const resDupRefund: any = await service.handleRazorpayWebhook(Buffer.from(rPart1), signWebhook(rPart1), 'evt_rp_1_dup');
    expect(resDupRefund.duplicate_refund).toBe(true);
    expect(resDupRefund.refunded_amount_paise).toBe(40000);

    // 5. Excess refund (70000 > remaining 60000) -> safely ignored
    const rExcess = JSON.stringify({
      event: 'refund.processed',
      created_at: 4,
      payload: { refund: { entity: { id: 'rfnd_excess', payment_id: 'pay_200', amount: 70000 } } },
    });
    const resExcess: any = await service.handleRazorpayWebhook(Buffer.from(rExcess), signWebhook(rExcess), 'evt_rp_ex');
    expect(resExcess.ignored_excess_refund).toBe(true);
    expect(resExcess.refunded_amount_paise).toBe(40000);

    // 6. Partial refund #2 (60000 paise) -> reaches 100000 paise -> FULL REFUND, but newer active subscription exists -> do NOT suspend subscription!
    newerCompletedExists = true;
    const rPart2 = JSON.stringify({
      event: 'refund.processed',
      created_at: 5,
      payload: { refund: { entity: { id: 'rfnd_2', payment_id: 'pay_200', amount: 60000 } } },
    });
    const resPart2: any = await service.handleRazorpayWebhook(Buffer.from(rPart2), signWebhook(rPart2), 'evt_rp_2');
    expect(resPart2.refund_status).toBe('full_refund');
    expect(resPart2.status).toBe('PAYMENT_REFUNDED');
    expect(invoiceRefunded).toBe(true);
    expect(subscriptionSuspended).toBe(false);

    // 7. Full refund on standalone subscription (no newer payment) -> suspends subscription
    currentStatus = 'PAYMENT_COMPLETED';
    currentMeta.refunded_amount_paise = 0;
    currentMeta.refunds = {};
    newerCompletedExists = false;
    const rFull = JSON.stringify({
      event: 'refund.processed',
      created_at: 6,
      payload: { refund: { entity: { id: 'rfnd_full', payment_id: 'pay_200', amount: 100000 } } },
    });
    const resFull: any = await service.handleRazorpayWebhook(Buffer.from(rFull), signWebhook(rFull), 'evt_rp_full');
    expect(resFull.status).toBe('PAYMENT_REFUNDED');
    expect(subscriptionSuspended).toBe(true);
  });

  it('enforces strict Test/Live webhook secret separation and rejects generic fallback', () => {
    const adapter = new RazorpayPaymentAdapter();

    // Missing TEST secret rejected
    delete process.env.RAZORPAY_WEBHOOK_SECRET_TEST;
    process.env.RAZORPAY_WEBHOOK_SECRET = 'generic_only';
    expect(() => resolveRazorpayConfig()).toThrow(/RAZORPAY_WEBHOOK_SECRET_TEST must be configured/i);

    // Missing LIVE secret rejected even when TEST and generic are set
    process.env.RAZORPAY_MODE = 'live';
    process.env.RAZORPAY_KEY_ID = 'rzp_live_9876543210';
    process.env.RAZORPAY_WEBHOOK_SECRET_TEST = 'test_only_secret';
    delete process.env.RAZORPAY_WEBHOOK_SECRET_LIVE;
    expect(() => resolveRazorpayConfig()).toThrow(/RAZORPAY_WEBHOOK_SECRET_LIVE must be configured/i);

    // Test secret cannot verify Live webhook, Live secret cannot verify Test webhook
    process.env.RAZORPAY_WEBHOOK_SECRET_LIVE = 'live_only_secret';
    const raw = JSON.stringify({ event: 'payment.captured' });
    const testSig = signWebhook(raw, 'test_only_secret');
    const liveSig = signWebhook(raw, 'live_only_secret');
    expect(adapter.verifyWebhookSignature(raw, testSig)).toBe(false);
    expect(adapter.verifyWebhookSignature(raw, liveSig)).toBe(true);

    process.env.RAZORPAY_MODE = 'test';
    process.env.RAZORPAY_KEY_ID = 'rzp_test_1234567890';
    expect(adapter.verifyWebhookSignature(raw, liveSig)).toBe(false);
    expect(adapter.verifyWebhookSignature(raw, testSig)).toBe(true);
  });

  it('fails closed on Redis outage in production, ignores spoofed x-forwarded-for, and enforces rate limits', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    process.env.CHECKOUT_TOKEN_SECRET = 'prod-checkout-secret';
    try {
      // 1. Missing Redis in production -> 503 ServiceUnavailableException
      const noRedisService = new PaymentsService(
        { executeAsSuperAdmin: jest.fn() } as any,
        undefined,
      );
      await expect(
        noRedisService.verifyRazorpayCheckout(
          {
            checkout_reference: 'CHK-1',
            admin_email: 'a@b.com',
            checkout_access_token: 't',
            razorpay_order_id: 'o',
            razorpay_payment_id: 'p',
            razorpay_signature: 's',
          },
          '1.2.3.4',
        ),
      ).rejects.toThrow(ServiceUnavailableException);

      // 2. Redis throws in production -> 503 ServiceUnavailableException
      const brokenRedisService = new PaymentsService(
        { executeAsSuperAdmin: jest.fn() } as any,
        { incr: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) } as any,
      );
      await expect(
        brokenRedisService.initiateRegistrationCheckout(
          {
            registration_id: regId,
            plan_id: subId,
            billing_cycle: 'monthly',
            admin_email: 'a@b.com',
            checkout_access_token: 't',
          },
          '1.2.3.4',
        ),
      ).rejects.toThrow(ServiceUnavailableException);

      // 3. Rate limit exceeded -> 429 TooManyRequests
      const rlService = new PaymentsService(
        { executeAsSuperAdmin: jest.fn() } as any,
        { incr: jest.fn().mockResolvedValue(21), expire: jest.fn() } as any,
      );
      await expect(
        rlService.verifyRazorpayCheckout(
          {
            checkout_reference: 'CHK-1',
            admin_email: 'a@b.com',
            checkout_access_token: 't',
            razorpay_order_id: 'o',
            razorpay_payment_id: 'p',
            razorpay_signature: 's',
          },
          '1.2.3.4',
        ),
      ).rejects.toThrow(HttpException);

      // 4. Controller uses req.ip and ignores spoofed x-forwarded-for
      const spyService = {
        verifyRazorpayCheckout: jest.fn().mockResolvedValue({ success: true }),
        initiateRegistrationCheckout: jest.fn().mockResolvedValue({ success: true }),
      } as any;
      const controller = new PaymentsController(spyService);
      await controller.verifyRazorpayCheckout({} as any, {
        ip: '203.0.113.9',
        headers: { 'x-forwarded-for': '127.0.0.1, 10.0.0.1' },
      } as any);
      expect(spyService.verifyRazorpayCheckout).toHaveBeenCalledWith(expect.anything(), '203.0.113.9');
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  it('handles API timeout, network error, invalid JSON, and concurrent webhook/verification race without duplicate side effects', async () => {
    const token = createCheckoutAccessToken(regId, 'admin@acme.in');
    const orderId = 'order_Race1';
    const paymentId = 'pay_Race1';
    const validSig = signCheckout(orderId, paymentId);

    const makePreAndLockQuery = (preStatus: string, lockStatus: string) => {
      let sawForUpdate = false;
      return jest.fn(async (sql: string) => {
        if (sql.includes('FROM payments p') && sql.includes('FOR UPDATE')) {
          sawForUpdate = true;
          return {
            rows: [{
              id: payId,
              tenant_id: tenantId,
              subscription_id: subId,
              registration_id: regId,
              checkout_reference: 'CHK-RACE-1',
              amount: 2499,
              currency: 'INR',
              provider: 'RAZORPAY',
              provider_transaction_id: orderId,
              status: lockStatus,
              metadata: { plan_name: 'Growth', billing_cycle: 'monthly', razorpay_order_id: orderId },
              admin_email: 'admin@acme.in',
              business_email: 'admin@acme.in',
            }],
          };
        }
        if (sql.includes('FROM payments p')) {
          return {
            rows: [{
              id: payId,
              tenant_id: tenantId,
              subscription_id: subId,
              registration_id: regId,
              checkout_reference: 'CHK-RACE-1',
              amount: 2499,
              currency: 'INR',
              provider: 'RAZORPAY',
              provider_transaction_id: orderId,
              status: sawForUpdate ? lockStatus : preStatus,
              metadata: { plan_name: 'Growth', billing_cycle: 'monthly', razorpay_order_id: orderId },
              admin_email: 'admin@acme.in',
              business_email: 'admin@acme.in',
            }],
          };
        }
        return { rows: [] };
      });
    };

    // 1. Timeout -> BadGatewayException
    global.fetch = jest.fn(async () => {
      const err: any = new Error('The operation timed out');
      err.name = 'TimeoutError';
      throw err;
    }) as any;
    await expect(
      createService(makePreAndLockQuery('PAYMENT_PENDING', 'PAYMENT_PENDING')).verifyRazorpayCheckout({
        checkout_reference: 'CHK-RACE-1',
        admin_email: 'admin@acme.in',
        checkout_access_token: token,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      }),
    ).rejects.toThrow(BadGatewayException);

    // 2. Network error -> BadGatewayException
    global.fetch = jest.fn(async () => {
      throw new Error('ECONNRESET');
    }) as any;
    await expect(
      createService(makePreAndLockQuery('PAYMENT_PENDING', 'PAYMENT_PENDING')).verifyRazorpayCheckout({
        checkout_reference: 'CHK-RACE-1',
        admin_email: 'admin@acme.in',
        checkout_access_token: token,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      }),
    ).rejects.toThrow(BadGatewayException);

    // 3. Invalid JSON -> BadGatewayException
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token');
      },
    }) as any) as any;
    await expect(
      createService(makePreAndLockQuery('PAYMENT_PENDING', 'PAYMENT_PENDING')).verifyRazorpayCheckout({
        checkout_reference: 'CHK-RACE-1',
        admin_email: 'admin@acme.in',
        checkout_access_token: token,
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      }),
    ).rejects.toThrow(BadGatewayException);

    // 4. Webhook completed payment WHILE fetchPaymentDetails was in flight -> returns already_completed with ZERO duplicate invoices/activation
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ id: paymentId, order_id: orderId, amount: 249900, currency: 'INR', status: 'captured' }),
    }) as any) as any;
    const raceQuery = makePreAndLockQuery('PAYMENT_PENDING', 'PAYMENT_COMPLETED');
    const raceRes: any = await createService(raceQuery).verifyRazorpayCheckout({
      checkout_reference: 'CHK-RACE-1',
      admin_email: 'admin@acme.in',
      checkout_access_token: token,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: validSig,
    });
    expect(raceRes.already_completed).toBe(true);
    expect(raceQuery.mock.calls.some(([s]) => String(s).includes('INSERT INTO invoices'))).toBe(false);
    expect(raceQuery.mock.calls.some(([s]) => String(s).includes('UPDATE tenant_subscriptions'))).toBe(false);
  });

  it('isolates pending checkout replays by plan_id, billing_cycle, provider, razorpay_order_id, and token expiry', async () => {
    const planA = '22222222-2222-4222-8222-222222222222';
    const planB = '66666666-6666-4666-8666-666666666666';
    const validToken = createCheckoutAccessToken(regId, 'admin@acme.in');
    const expiredToken = createCheckoutAccessToken(regId, 'admin@acme.in', -60);

    // 1. Expired token rejected
    await expect(
      createService(jest.fn()).initiateRegistrationCheckout({
        registration_id: regId,
        plan_id: planA,
        billing_cycle: 'monthly',
        admin_email: 'admin@acme.in',
        checkout_access_token: expiredToken,
      }),
    ).rejects.toThrow(ForbiddenException);

    // 2. Same plan & billing cycle with valid Razorpay order replays cleanly
    const replayQuery = jest.fn(async (sql: string, params?: any[]) => {
      if (sql.includes('FROM company_registrations')) {
        return { rows: [{ id: regId, admin_email: 'admin@acme.in', business_email: 'admin@acme.in', status: 'PAYMENT_PENDING', tenant_id: tenantId }] };
      }
      if (sql.includes('FROM subscription_plans')) {
        return { rows: [{ id: planA, name: 'Growth', slug: 'growth', monthly_price: 2499, annual_price: 24990, is_active: true }] };
      }
      if (sql.includes('FROM payments p')) {
        expect(params?.[3]).toBe(planA);
        expect(params?.[4]).toBe('monthly');
        return {
          rows: [{
            id: payId,
            checkout_reference: 'CHK-REPLAY-1',
            status: 'PAYMENT_PENDING',
            amount: 2499,
            currency: 'INR',
            provider: 'RAZORPAY',
            metadata: { plan_id: planA, plan_name: 'Growth', billing_cycle: 'monthly', razorpay_order_id: 'order_R1' },
            subscription_status: 'PAYMENT_PENDING',
          }],
        };
      }
      return { rows: [] };
    });

    const replayRes: any = await createService(replayQuery).initiateRegistrationCheckout({
      registration_id: regId,
      plan_id: planA,
      billing_cycle: 'monthly',
      admin_email: 'admin@acme.in',
      checkout_access_token: validToken,
    });
    expect(replayRes.idempotent_replay).toBe(true);
    expect(replayRes.checkout_reference).toBe('CHK-REPLAY-1');

    // 3. Different plan with identical price (planB, 2499) -> activePendingRes returns empty and creates NEW Razorpay order
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ id: 'order_NEW_B', amount: 294882, currency: 'INR' }),
    }) as any) as any;

    const newOrderQuery = jest.fn(async (sql: string) => {
      if (sql.includes('FROM company_registrations')) {
        return { rows: [{ id: regId, admin_email: 'admin@acme.in', business_email: 'admin@acme.in', status: 'PAYMENT_PENDING', tenant_id: tenantId }] };
      }
      if (sql.includes('FROM subscription_plans')) {
        return { rows: [{ id: planB, name: 'Pro Alt', slug: 'pro-alt', monthly_price: 2499, annual_price: 24990, is_active: true }] };
      }
      if (sql.includes('FROM payments p')) {
        return { rows: [] };
      }
      if (sql.includes('FROM tenant_subscriptions')) {
        return { rows: [{ id: subId }] };
      }
      if (sql.includes('INSERT INTO payments')) {
        return { rows: [{ id: 'new-pay-id', checkout_reference: 'CHK-NEW-B', status: 'PAYMENT_PENDING', amount: 2948.82, currency: 'INR', provider: 'RAZORPAY' }] };
      }
      return { rows: [] };
    });

    const newRes: any = await createService(newOrderQuery).initiateRegistrationCheckout({
      registration_id: regId,
      plan_id: planB,
      billing_cycle: 'monthly',
      admin_email: 'admin@acme.in',
      checkout_access_token: validToken,
    });
    expect(newRes.idempotent_replay).toBe(false);
    expect(newRes.gateway_order_id).toBe('order_NEW_B');
  });
});
