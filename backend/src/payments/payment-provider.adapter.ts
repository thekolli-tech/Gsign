import * as crypto from 'crypto';

export interface CheckoutSessionInitResult {
  provider: 'RAZORPAY' | 'STRIPE' | 'MANUAL' | 'SIMULATED';
  providerTransactionId: string;
  checkoutUrl: string | null;
  mode: 'gateway' | 'simulated_dev' | 'manual_pending';
  isSimulated: boolean;
  gatewayOrderId?: string;
  gatewayKeyId?: string;
  gatewayMode?: 'test' | 'live';
}

export interface RazorpayPaymentDetails {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
}

export interface PaymentProviderAdapter {
  readonly providerName: CheckoutSessionInitResult['provider'];
  readonly isSimulated: boolean;
  createCheckoutSession(input: {
    checkoutReference: string;
    amountInr: number;
    currency: 'INR';
    tenantId: string;
    planName: string;
    billingCycle: 'monthly' | 'annual';
  }): Promise<CheckoutSessionInitResult>;
  verifyWebhookSignature(rawPayload: string, signature?: string): boolean;
}

export interface RazorpayResolvedConfig {
  mode: 'test' | 'live';
  keyId: string;
  keySecret: string;
  webhookSecret: string;
}

export function resolveRazorpayConfig(): RazorpayResolvedConfig {
  const rawMode = (process.env.RAZORPAY_MODE || '').trim().toLowerCase();
  if (rawMode !== 'test' && rawMode !== 'live') {
    throw new Error(
      'RAZORPAY_MODE must be explicitly configured as "test" or "live".',
    );
  }

  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) {
    throw new Error(
      'Razorpay credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) must be configured.',
    );
  }

  if (rawMode === 'test' && !keyId.startsWith('rzp_test_')) {
    throw new Error(
      'Razorpay configuration mismatch: RAZORPAY_MODE=test requires an rzp_test_ key ID.',
    );
  }
  if (rawMode === 'live' && !keyId.startsWith('rzp_live_')) {
    throw new Error(
      'Razorpay configuration mismatch: RAZORPAY_MODE=live requires an rzp_live_ key ID.',
    );
  }

  const webhookSecret =
    rawMode === 'live'
      ? (process.env.RAZORPAY_WEBHOOK_SECRET_LIVE || '').trim()
      : (process.env.RAZORPAY_WEBHOOK_SECRET_TEST || '').trim();

  if (!webhookSecret) {
    const envName = rawMode === 'live' ? 'RAZORPAY_WEBHOOK_SECRET_LIVE' : 'RAZORPAY_WEBHOOK_SECRET_TEST';
    throw new Error(`${envName} must be configured for RAZORPAY_MODE=${rawMode}.`);
  }

  return {
    mode: rawMode,
    keyId,
    keySecret,
    webhookSecret,
  };
}

export function isRazorpayConfigured(): boolean {
  return Boolean(
    process.env.RAZORPAY_MODE?.trim() ||
      (process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()),
  );
}

export function getRazorpayKeyMode(): 'test' | 'live' {
  return resolveRazorpayConfig().mode;
}

export class RazorpayPaymentAdapter implements PaymentProviderAdapter {
  readonly providerName = 'RAZORPAY' as const;
  readonly isSimulated = false;

  async createCheckoutSession(input: {
    checkoutReference: string;
    amountInr: number;
    currency: 'INR';
    tenantId: string;
    planName: string;
    billingCycle: 'monthly' | 'annual';
  }): Promise<CheckoutSessionInitResult> {
    const config = resolveRazorpayConfig();
    const amountPaise = Math.round(Number(input.amountInr) * 100);
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
      throw new Error('Invalid Razorpay order amount.');
    }

    const timeoutMs = Math.max(1000, Number(process.env.RAZORPAY_HTTP_TIMEOUT_MS) || 10000);
    const authHeader = `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64')}`;
    let response: Response;
    try {
      response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          amount: amountPaise,
          currency: input.currency,
          receipt: input.checkoutReference.slice(0, 40),
          notes: {
            checkout_reference: input.checkoutReference,
            tenant_id: input.tenantId,
            plan_name: input.planName,
            billing_cycle: input.billingCycle,
          },
        }),
      });
    } catch (err: any) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new Error(`Razorpay Orders API request timed out after ${timeoutMs}ms.`);
      }
      throw new Error(err?.message || 'Network error while contacting Razorpay Orders API.');
    }

    const data: any = await response.json().catch(() => {
      throw new Error(`Invalid JSON response from Razorpay Orders API (${response.status}).`);
    });
    if (!response.ok || !data?.id) {
      const errDesc =
        data?.error?.description || data?.message || `Razorpay Orders API failed (${response.status})`;
      throw new Error(errDesc);
    }

    return {
      provider: 'RAZORPAY',
      providerTransactionId: String(data.id),
      checkoutUrl: null,
      mode: 'gateway',
      isSimulated: false,
      gatewayOrderId: String(data.id),
      gatewayKeyId: config.keyId,
      gatewayMode: config.mode,
    };
  }

  async fetchPaymentDetails(paymentId: string): Promise<RazorpayPaymentDetails> {
    const config = resolveRazorpayConfig();
    const cleanId = (paymentId || '').trim();
    if (!cleanId) {
      throw new Error('Razorpay payment ID is required.');
    }
    const timeoutMs = Math.max(1000, Number(process.env.RAZORPAY_HTTP_TIMEOUT_MS) || 10000);
    const authHeader = `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64')}`;
    let response: Response;
    try {
      response = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(cleanId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: authHeader,
          },
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
    } catch (err: any) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new Error(`Razorpay Payments API request timed out after ${timeoutMs}ms.`);
      }
      throw new Error(err?.message || 'Network error while contacting Razorpay Payments API.');
    }
    const data: any = await response.json().catch(() => {
      throw new Error(`Invalid JSON response from Razorpay Payments API (${response.status}).`);
    });
    if (!response.ok || !data?.id || !data?.status) {
      const errDesc =
        data?.error?.description ||
        data?.message ||
        `Razorpay Payments API failed (${response.status})`;
      throw new Error(errDesc);
    }
    return {
      id: String(data.id),
      order_id: String(data.order_id || ''),
      amount: Number(data.amount),
      currency: String(data.currency || ''),
      status: String(data.status || ''),
    };
  }

  verifyCheckoutSignature(params: {
    orderId: string;
    paymentId: string;
    signature: string;
  }): boolean {
    const config = resolveRazorpayConfig();
    if (!params.orderId || !params.paymentId || !params.signature) {
      return false;
    }
    const payload = `${params.orderId}|${params.paymentId}`;
    const expected = crypto.createHmac('sha256', config.keySecret).update(payload).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(params.signature.trim(), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  verifyWebhookSignature(rawPayload: string | Buffer, signature?: string): boolean {
    const config = resolveRazorpayConfig();
    if (
      !config.webhookSecret ||
      !signature ||
      !rawPayload ||
      (typeof rawPayload === 'string' && rawPayload.length === 0)
    ) {
      return false;
    }
    const expected = crypto
      .createHmac('sha256', config.webhookSecret)
      .update(rawPayload)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature.trim(), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
}

export class SimulatedDevPaymentAdapter implements PaymentProviderAdapter {
  readonly providerName = 'SIMULATED' as const;
  readonly isSimulated = true;

  async createCheckoutSession(input: {
    checkoutReference: string;
  }): Promise<CheckoutSessionInitResult> {
    return {
      provider: 'SIMULATED',
      providerTransactionId: `sim_init_${crypto.createHash('sha256').update(input.checkoutReference).digest('hex').slice(0, 16)}`,
      checkoutUrl: null,
      mode: 'simulated_dev',
      isSimulated: true,
    };
  }

  verifyWebhookSignature(rawPayload: string, signature?: string): boolean {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (!secret || !signature) return false;
    const expected = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
}

export class ManualPendingPaymentAdapter implements PaymentProviderAdapter {
  readonly providerName = 'MANUAL' as const;
  readonly isSimulated = false;

  async createCheckoutSession(input: {
    checkoutReference: string;
  }): Promise<CheckoutSessionInitResult> {
    return {
      provider: 'MANUAL',
      providerTransactionId: `man_init_${input.checkoutReference}`,
      checkoutUrl: null,
      mode: 'manual_pending',
      isSimulated: false,
    };
  }

  verifyWebhookSignature(rawPayload: string, signature?: string): boolean {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (!secret || !signature) return false;
    const expected = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
}

export function resolvePaymentProviderAdapter(): PaymentProviderAdapter {
  const forced = (process.env.PAYMENT_PROVIDER || '').trim().toLowerCase();
  if (forced === 'manual') return new ManualPendingPaymentAdapter();
  if (forced === 'simulated') return new SimulatedDevPaymentAdapter();
  if (forced === 'razorpay' || isRazorpayConfigured()) {
    return new RazorpayPaymentAdapter();
  }
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  if (isProd) {
    return new ManualPendingPaymentAdapter();
  }
  return new SimulatedDevPaymentAdapter();
}
