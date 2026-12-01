import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PoolClient } from 'pg';
import { DatabaseService } from '../database/database.service';
import {
  RazorpayPaymentAdapter,
  getRazorpayKeyMode,
  resolvePaymentProviderAdapter,
} from '../payments/payment-provider.adapter';
import {
  getCreditPackageWithPricing,
  isValidCreditPackageCode,
  listCreditPackagesWithPricing,
} from './credits.types';

export interface InitiateCreditCheckoutInput {
  package_code: string;
}

export interface VerifyCreditCheckoutInput {
  checkout_reference?: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

@Injectable()
export class CreditsService {
  constructor(private readonly db: DatabaseService) {}

  getCatalog() {
    return {
      currency: 'INR',
      gst_rate: 0.18,
      packages: listCreditPackagesWithPricing().map((pkg) => ({
        code: pkg.code,
        name: pkg.name,
        credits: pkg.credits,
        tagline: pkg.tagline,
        badge: pkg.badge || null,
        base_amount: pkg.pricing.baseAmount,
        gst_rate: pkg.pricing.gstRate,
        gst_amount: pkg.pricing.taxAmount,
        total_amount: pkg.pricing.totalAmount,
        total_paise: pkg.pricing.totalPaise,
        currency: pkg.currency,
        per_credit_base_amount: pkg.perCreditBaseAmount,
      })),
    };
  }

  async getWalletSummary(tenantId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const walletRes = await client.query(
        `SELECT tenant_id, credits_purchased, credits_consumed, credits_reversed, credits_remaining, updated_at
         FROM document_credit_wallets
         WHERE tenant_id = $1::uuid`,
        [tenantId],
      );

      const wallet = walletRes.rows[0]
        ? {
            tenant_id: walletRes.rows[0].tenant_id,
            credits_purchased: Number(walletRes.rows[0].credits_purchased),
            credits_consumed: Number(walletRes.rows[0].credits_consumed),
            credits_reversed: Number(walletRes.rows[0].credits_reversed),
            credits_remaining: Number(walletRes.rows[0].credits_remaining),
            updated_at: walletRes.rows[0].updated_at,
          }
        : {
            tenant_id: tenantId,
            credits_purchased: 0,
            credits_consumed: 0,
            credits_reversed: 0,
            credits_remaining: 0,
            updated_at: null,
          };

      const purchasesRes = await client.query(
        `SELECT id, package_code, package_name, credits, base_amount, gst_amount, total_amount, currency,
                checkout_reference, razorpay_order_id, razorpay_payment_id, status, created_at, verified_at, refunded_at
         FROM document_credit_purchases
         WHERE tenant_id = $1::uuid
         ORDER BY created_at DESC
         LIMIT 25`,
        [tenantId],
      );

      const ledgerRes = await client.query(
        `SELECT id, entry_type, credits_delta, balance_after, purchase_id, agreement_id,
                reference_id, reason, created_at
         FROM document_credit_ledger
         WHERE tenant_id = $1::uuid
         ORDER BY created_at DESC
         LIMIT 50`,
        [tenantId],
      );

      return {
        wallet,
        purchases: purchasesRes.rows.map((row) => ({
          ...row,
          credits: Number(row.credits),
          base_amount: Number(row.base_amount),
          gst_amount: Number(row.gst_amount),
          total_amount: Number(row.total_amount),
        })),
        ledger: ledgerRes.rows.map((row) => ({
          ...row,
          credits_delta: Number(row.credits_delta),
          balance_after: Number(row.balance_after),
        })),
      };
    });
  }

  async initiateCheckout(
    tenantId: string,
    userId: string | null,
    input: InitiateCreditCheckoutInput,
    userEmail?: string | null,
  ) {
    const rawCode = String(input.package_code || '').trim().toLowerCase();
    if (!isValidCreditPackageCode(rawCode)) {
      throw new BadRequestException(
        'Invalid credit package. Must be one of: single, starter_pack, value_pack.',
      );
    }

    const pkg = getCreditPackageWithPricing(rawCode);
    const adapter = resolvePaymentProviderAdapter();
    if (!(adapter instanceof RazorpayPaymentAdapter)) {
      throw new ServiceUnavailableException(
        'Razorpay payment gateway is not configured for pay-as-you-go document credits.',
      );
    }

    const checkoutReference = `CRD-${crypto.randomUUID().slice(0, 8).toUpperCase()}-${Date.now()}`;
    const tenantInfo = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT id, name FROM tenants WHERE id = $1::uuid`,
        [tenantId],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Workspace tenant not found.');
      }
      let resolvedEmail = (userEmail || '').trim();
      if (!resolvedEmail && userId) {
        const userRes = await client.query(
          `SELECT email FROM users WHERE id = $1::uuid LIMIT 1`,
          [userId],
        );
        resolvedEmail = String(userRes.rows[0]?.email || '').trim();
      }
      return {
        id: res.rows[0].id,
        name: res.rows[0].name,
        email: resolvedEmail,
      };
    });

    const sessionInit = await adapter.createCheckoutSession({
      checkoutReference,
      amountInr: pkg.pricing.totalAmount,
      currency: 'INR',
      tenantId,
      planName: `${pkg.name} (${pkg.credits} Document Credits)`,
      billingCycle: 'monthly',
    });
    const orderId = sessionInit.gatewayOrderId || sessionInit.providerTransactionId;

    const paymentMetadata = {
      purchase_type: 'document_credits',
      package_code: pkg.code,
      package_name: pkg.name,
      credits: pkg.credits,
      base_amount: pkg.pricing.baseAmount,
      gst_rate: pkg.pricing.gstRate,
      tax_amount: pkg.pricing.taxAmount,
      total_amount: pkg.pricing.totalAmount,
      razorpay_order_id: orderId,
      razorpay_key_mode: getRazorpayKeyMode(),
    };

    await this.db.executeWithTenantContext(tenantId, async (client) => {
      const paymentRes = await client.query(
        `INSERT INTO payments (
           tenant_id, subscription_id, checkout_reference, amount, currency,
           provider, provider_transaction_id, status, metadata
         )
         VALUES ($1::uuid, NULL, $2, $3, 'INR', 'RAZORPAY', $4, 'PAYMENT_PENDING', $5::jsonb)
         RETURNING id`,
        [
          tenantId,
          checkoutReference,
          pkg.pricing.totalAmount,
          orderId,
          JSON.stringify(paymentMetadata),
        ],
      );

      await client.query(
        `INSERT INTO document_credit_purchases (
           tenant_id, package_code, package_name, credits, base_amount, gst_amount, total_amount,
           currency, checkout_reference, razorpay_order_id, payment_id, status, metadata, purchased_by
         )
         VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, 'INR', $8, $9, $10::uuid, 'PENDING', $11::jsonb, $12::uuid)`,
        [
          tenantId,
          pkg.code,
          pkg.name,
          pkg.credits,
          pkg.pricing.baseAmount,
          pkg.pricing.taxAmount,
          pkg.pricing.totalAmount,
          checkoutReference,
          orderId,
          paymentRes.rows[0].id,
          JSON.stringify(paymentMetadata),
          userId || null,
        ],
      );
    });

    return {
      checkout_reference: checkoutReference,
      package: {
        code: pkg.code,
        name: pkg.name,
        credits: pkg.credits,
        base_amount: pkg.pricing.baseAmount,
        gst_rate: pkg.pricing.gstRate,
        gst_amount: pkg.pricing.taxAmount,
        total_amount: pkg.pricing.totalAmount,
        total_paise: pkg.pricing.totalPaise,
        currency: 'INR',
      },
      razorpay: {
        key_id: sessionInit.gatewayKeyId || '',
        order_id: orderId,
        amount_inr: pkg.pricing.totalAmount,
        amount_paise: pkg.pricing.totalPaise,
        currency: 'INR',
        name: 'GSIGN Document Credits',
        description: `${pkg.name} (${pkg.credits} Document Credit${pkg.credits > 1 ? 's' : ''})`,
        prefill: {
          name: tenantInfo.name,
          email: tenantInfo.email || '',
        },
      },
    };
  }

  async verifyCheckout(
    tenantId: string,
    userId: string | null,
    dto: VerifyCreditCheckoutInput,
  ) {
    const adapter = resolvePaymentProviderAdapter();
    if (!(adapter instanceof RazorpayPaymentAdapter)) {
      throw new ServiceUnavailableException('Razorpay payment verification is not configured.');
    }

    const cleanOrderId = String(dto.razorpay_order_id || '').trim();
    const cleanPaymentId = String(dto.razorpay_payment_id || '').trim();
    const cleanSignature = String(dto.razorpay_signature || '').trim();

    if (!cleanOrderId || !cleanPaymentId || !cleanSignature) {
      throw new BadRequestException(
        'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.',
      );
    }

    const isValidSig = adapter.verifyCheckoutSignature({
      orderId: cleanOrderId,
      paymentId: cleanPaymentId,
      signature: cleanSignature,
    });
    if (!isValidSig) {
      throw new UnauthorizedException('Invalid Razorpay checkout signature.');
    }

    const rzpPayment = await adapter.fetchPaymentDetails(cleanPaymentId);
    if (rzpPayment.order_id && rzpPayment.order_id !== cleanOrderId) {
      throw new BadRequestException('Razorpay payment does not match the expected order ID.');
    }
    if (String(rzpPayment.currency || 'INR').toUpperCase() !== 'INR') {
      throw new BadRequestException('Unexpected payment currency.');
    }
    if (rzpPayment.status !== 'captured' && rzpPayment.status !== 'authorized') {
      throw new BadGatewayException(
        `Payment is in status "${rzpPayment.status}" and cannot be credited.`,
      );
    }

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const purchaseRes = await client.query(
        `SELECT *
         FROM document_credit_purchases
         WHERE tenant_id = $1::uuid
           AND (razorpay_order_id = $2 OR checkout_reference = $3)
         FOR UPDATE`,
        [tenantId, cleanOrderId, dto.checkout_reference || ''],
      );

      if (purchaseRes.rows.length === 0) {
        throw new NotFoundException('Document credit purchase order not found.');
      }

      const purchase = purchaseRes.rows[0];
      const expectedPaise = Math.round(Number(purchase.total_amount) * 100);
      if (Number(rzpPayment.amount) !== expectedPaise) {
        throw new BadRequestException(
          `Paid amount mismatch: expected ${expectedPaise} paise, got ${rzpPayment.amount} paise.`,
        );
      }

      if (purchase.status === 'COMPLETED') {
        const walletRes = await client.query(
          `SELECT credits_purchased, credits_consumed, credits_reversed, credits_remaining
           FROM document_credit_wallets WHERE tenant_id = $1::uuid`,
          [tenantId],
        );
        return {
          success: true,
          already_allocated: true,
          checkout_reference: purchase.checkout_reference,
          status: 'COMPLETED',
          credits_added: Number(purchase.credits),
          wallet: walletRes.rows[0] || null,
        };
      }

      if (rzpPayment.status === 'authorized') {
        await client.query(
          `UPDATE payments
           SET status = 'PAYMENT_PROCESSING',
               metadata = COALESCE(metadata, '{}'::jsonb) || $2::jsonb
           WHERE id = $1::uuid AND status = 'PAYMENT_PENDING'`,
          [
            purchase.payment_id,
            JSON.stringify({
              razorpay_order_id: cleanOrderId,
              razorpay_payment_id: cleanPaymentId,
              checkout_signature_verified: true,
            }),
          ],
        );
        return {
          success: true,
          awaiting_capture: true,
          checkout_reference: purchase.checkout_reference,
          status: 'PAYMENT_PROCESSING',
        };
      }

      if (process.env.RAZORPAY_REQUIRE_WEBHOOK_ONLY === 'true') {
        await client.query(
          `UPDATE payments
           SET status = 'PAYMENT_PROCESSING',
               metadata = COALESCE(metadata, '{}'::jsonb) || $2::jsonb
           WHERE id = $1::uuid AND status = 'PAYMENT_PENDING'`,
          [
            purchase.payment_id,
            JSON.stringify({
              razorpay_order_id: cleanOrderId,
              razorpay_payment_id: cleanPaymentId,
              checkout_signature_verified: true,
            }),
          ],
        );
        return {
          success: true,
          awaiting_webhook: true,
          checkout_reference: purchase.checkout_reference,
          status: 'PAYMENT_PROCESSING',
        };
      }

      return this.allocateCreditsForVerifiedPaymentInTx(client, {
        tenantId,
        purchaseId: purchase.id,
        paymentId: purchase.payment_id,
        razorpayOrderId: cleanOrderId,
        razorpayPaymentId: cleanPaymentId,
        actorUserId: userId,
      });
    });
  }

  async allocateCreditsForVerifiedPaymentInTx(
    client: PoolClient,
    params: {
      tenantId: string;
      purchaseId?: string;
      paymentId?: string | null;
      razorpayOrderId?: string | null;
      razorpayPaymentId: string;
      actorUserId?: string | null;
    },
  ) {
    const purchaseRes = await client.query(
      `SELECT *
       FROM document_credit_purchases
       WHERE tenant_id = $1::uuid
         AND (
           ($2::uuid IS NOT NULL AND id = $2::uuid)
           OR ($3::uuid IS NOT NULL AND payment_id = $3::uuid)
           OR ($4::text IS NOT NULL AND razorpay_order_id = $4::text)
         )
       FOR UPDATE`,
      [
        params.tenantId,
        params.purchaseId || null,
        params.paymentId || null,
        params.razorpayOrderId || null,
      ],
    );

    if (purchaseRes.rows.length === 0) {
      return null;
    }

    const purchase = purchaseRes.rows[0];
    const idempotencyKey = `alloc:${purchase.id}`;

    const existingLedger = await client.query(
      `SELECT id, balance_after FROM document_credit_ledger
       WHERE tenant_id = $1::uuid AND idempotency_key = $2`,
      [params.tenantId, idempotencyKey],
    );

    if (purchase.status === 'COMPLETED' || existingLedger.rows.length > 0) {
      const walletRes = await client.query(
        `SELECT credits_purchased, credits_consumed, credits_reversed, credits_remaining
         FROM document_credit_wallets WHERE tenant_id = $1::uuid`,
        [params.tenantId],
      );
      return {
        success: true,
        already_allocated: true,
        checkout_reference: purchase.checkout_reference,
        status: 'COMPLETED',
        credits_added: Number(purchase.credits),
        wallet: walletRes.rows[0] || null,
      };
    }

    const replayRes = await client.query(
      `SELECT id FROM document_credit_purchases
       WHERE razorpay_payment_id = $1 AND id <> $2::uuid`,
      [params.razorpayPaymentId, purchase.id],
    );
    if (replayRes.rows.length > 0) {
      throw new ConflictException('Razorpay payment ID has already been applied to another credit purchase.');
    }

    const creditsToAdd = Number(purchase.credits);
    const walletRes = await client.query(
      `INSERT INTO document_credit_wallets (
         tenant_id, credits_purchased, credits_consumed, credits_reversed, credits_remaining, updated_at
       )
       VALUES ($1::uuid, $2, 0, 0, $2, NOW())
       ON CONFLICT (tenant_id) DO UPDATE
       SET credits_purchased = document_credit_wallets.credits_purchased + EXCLUDED.credits_purchased,
           credits_remaining = document_credit_wallets.credits_remaining + EXCLUDED.credits_remaining,
           updated_at = NOW()
       RETURNING tenant_id, credits_purchased, credits_consumed, credits_reversed, credits_remaining`,
      [params.tenantId, creditsToAdd],
    );

    const updatedWallet = walletRes.rows[0];

    await client.query(
      `INSERT INTO document_credit_ledger (
         tenant_id, entry_type, credits_delta, balance_after, purchase_id,
         reference_id, idempotency_key, reason, created_by
       )
       VALUES ($1::uuid, 'ALLOCATE', $2, $3, $4::uuid, $5, $6, $7, $8::uuid)`,
      [
        params.tenantId,
        creditsToAdd,
        Number(updatedWallet.credits_remaining),
        purchase.id,
        params.razorpayPaymentId,
        idempotencyKey,
        `Purchased ${purchase.package_name} (${creditsToAdd} credit${creditsToAdd > 1 ? 's' : ''})`,
        params.actorUserId || purchase.purchased_by || null,
      ],
    );

    await client.query(
      `UPDATE document_credit_purchases
       SET status = 'COMPLETED',
           razorpay_payment_id = $2,
           verified_at = COALESCE(verified_at, NOW())
       WHERE id = $1::uuid`,
      [purchase.id, params.razorpayPaymentId],
    );

    if (purchase.payment_id) {
      await client.query(
        `UPDATE payments
         SET status = 'PAYMENT_COMPLETED',
             provider_transaction_id = $2,
             verified_at = COALESCE(verified_at, NOW()),
             metadata = COALESCE(metadata, '{}'::jsonb) || $3::jsonb
         WHERE id = $1::uuid`,
        [
          purchase.payment_id,
          params.razorpayPaymentId,
          JSON.stringify({
            razorpay_payment_id: params.razorpayPaymentId,
            credits_allocated: creditsToAdd,
            credit_purchase_id: purchase.id,
          }),
        ],
      );
    }

    return {
      success: true,
      already_allocated: false,
      checkout_reference: purchase.checkout_reference,
      status: 'COMPLETED',
      credits_added: creditsToAdd,
      wallet: {
        tenant_id: updatedWallet.tenant_id,
        credits_purchased: Number(updatedWallet.credits_purchased),
        credits_consumed: Number(updatedWallet.credits_consumed),
        credits_reversed: Number(updatedWallet.credits_reversed),
        credits_remaining: Number(updatedWallet.credits_remaining),
      },
    };
  }

  async markCreditPurchaseFailedInTx(
    client: PoolClient,
    params: { tenantId: string; paymentId?: string | null; razorpayOrderId?: string | null },
  ) {
    await client.query(
      `UPDATE document_credit_purchases
       SET status = 'FAILED'
       WHERE tenant_id = $1::uuid
         AND status = 'PENDING'
         AND (
           ($2::uuid IS NOT NULL AND payment_id = $2::uuid)
           OR ($3::text IS NOT NULL AND razorpay_order_id = $3::text)
         )`,
      [params.tenantId, params.paymentId || null, params.razorpayOrderId || null],
    );
  }

  async reverseCreditsForRefundInTx(
    client: PoolClient,
    params: {
      tenantId: string;
      paymentId?: string | null;
      razorpayPaymentId?: string | null;
      reason?: string;
    },
  ) {
    const purchaseRes = await client.query(
      `SELECT *
       FROM document_credit_purchases
       WHERE tenant_id = $1::uuid
         AND (
           ($2::uuid IS NOT NULL AND payment_id = $2::uuid)
           OR ($3::text IS NOT NULL AND razorpay_payment_id = $3::text)
         )
       FOR UPDATE`,
      [params.tenantId, params.paymentId || null, params.razorpayPaymentId || null],
    );

    if (purchaseRes.rows.length === 0) {
      return null;
    }

    const purchase = purchaseRes.rows[0];
    if (purchase.status !== 'COMPLETED') {
      return { reversed: false, status: purchase.status };
    }

    const idempotencyKey = `refund:${purchase.id}`;
    const existingLedger = await client.query(
      `SELECT id FROM document_credit_ledger
       WHERE tenant_id = $1::uuid AND idempotency_key = $2`,
      [params.tenantId, idempotencyKey],
    );
    if (existingLedger.rows.length > 0) {
      return { reversed: true, already_reversed: true };
    }

    const walletRes = await client.query(
      `SELECT credits_remaining FROM document_credit_wallets
       WHERE tenant_id = $1::uuid FOR UPDATE`,
      [params.tenantId],
    );

    const currentRemaining = Number(walletRes.rows[0]?.credits_remaining ?? 0);
    const creditsToReverse = Math.min(Number(purchase.credits), currentRemaining);
    const nextBalance = currentRemaining - creditsToReverse;

    if (walletRes.rows.length > 0) {
      await client.query(
        `UPDATE document_credit_wallets
         SET credits_reversed = credits_reversed + $2,
             credits_remaining = $3,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid`,
        [params.tenantId, creditsToReverse, nextBalance],
      );
    }

    await client.query(
      `INSERT INTO document_credit_ledger (
         tenant_id, entry_type, credits_delta, balance_after, purchase_id,
         reference_id, idempotency_key, reason
       )
       VALUES ($1::uuid, 'REFUND_REVERSAL', $2, $3, $4::uuid, $5, $6, $7)`,
      [
        params.tenantId,
        -creditsToReverse,
        nextBalance,
        purchase.id,
        params.razorpayPaymentId || purchase.razorpay_payment_id || purchase.checkout_reference,
        idempotencyKey,
        params.reason || `Refund reversal for ${purchase.package_name} (${purchase.checkout_reference})`,
      ],
    );

    await client.query(
      `UPDATE document_credit_purchases
       SET status = 'REFUNDED',
           refunded_at = NOW()
       WHERE id = $1::uuid`,
      [purchase.id],
    );

    return {
      reversed: true,
      credits_reversed: creditsToReverse,
      balance_after: nextBalance,
    };
  }

  async consumeCreditInTx(
    client: PoolClient,
    params: {
      tenantId: string;
      agreementId: string;
      agreementNumber: string;
      userId: string | null;
    },
  ): Promise<{ consumed: boolean; remaining: number }> {
    const walletRes = await client.query(
      `SELECT credits_remaining
       FROM document_credit_wallets
       WHERE tenant_id = $1::uuid
       FOR UPDATE`,
      [params.tenantId],
    );

    const available = Number(walletRes.rows[0]?.credits_remaining ?? 0);
    if (available <= 0) {
      return { consumed: false, remaining: 0 };
    }

    const updatedRes = await client.query(
      `UPDATE document_credit_wallets
       SET credits_consumed = credits_consumed + 1,
           credits_remaining = credits_remaining - 1,
           updated_at = NOW()
       WHERE tenant_id = $1::uuid AND credits_remaining > 0
       RETURNING credits_remaining`,
      [params.tenantId],
    );

    if (updatedRes.rows.length === 0) {
      return { consumed: false, remaining: 0 };
    }

    const nextRemaining = Number(updatedRes.rows[0].credits_remaining);

    await client.query(
      `INSERT INTO document_credit_ledger (
         tenant_id, entry_type, credits_delta, balance_after, agreement_id,
         reference_id, idempotency_key, reason, created_by
       )
       VALUES ($1::uuid, 'CONSUME', -1, $2, $3::uuid, $4, $5, $6, $7::uuid)`,
      [
        params.tenantId,
        nextRemaining,
        params.agreementId,
        params.agreementNumber,
        `consume:${params.agreementId}`,
        `Used 1 document credit for ${params.agreementNumber} after monthly plan allowance was exhausted`,
        params.userId || null,
      ],
    );

    return { consumed: true, remaining: nextRemaining };
  }

  async getAdminSummary() {
    return this.db.executeAsSuperAdmin(async (client) => {
      const totalsRes = await client.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_purchases,
          COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending_purchases,
          COUNT(*) FILTER (WHERE status = 'REFUNDED')::int AS refunded_purchases,
          COALESCE(SUM(credits) FILTER (WHERE status = 'COMPLETED'), 0)::int AS total_credits_sold,
          COALESCE(SUM(base_amount) FILTER (WHERE status = 'COMPLETED'), 0)::numeric(12,2) AS total_base_revenue,
          COALESCE(SUM(gst_amount) FILTER (WHERE status = 'COMPLETED'), 0)::numeric(12,2) AS total_gst_collected,
          COALESCE(SUM(total_amount) FILTER (WHERE status = 'COMPLETED'), 0)::numeric(12,2) AS total_revenue
        FROM document_credit_purchases
      `);

      const walletTotalsRes = await client.query(`
        SELECT
          COALESCE(SUM(credits_purchased), 0)::int AS wallet_credits_purchased,
          COALESCE(SUM(credits_consumed), 0)::int AS wallet_credits_consumed,
          COALESCE(SUM(credits_reversed), 0)::int AS wallet_credits_reversed,
          COALESCE(SUM(credits_remaining), 0)::int AS wallet_credits_remaining
        FROM document_credit_wallets
      `);

      const recentRes = await client.query(`
        SELECT p.id, p.tenant_id, t.name AS tenant_name, p.package_code, p.package_name,
               p.credits, p.base_amount, p.gst_amount, p.total_amount, p.status,
               p.checkout_reference, p.razorpay_payment_id, p.created_at, p.verified_at
        FROM document_credit_purchases p
        JOIN tenants t ON t.id = p.tenant_id
        ORDER BY p.created_at DESC
        LIMIT 30
      `);

      const totals = totalsRes.rows[0] || {};
      const walletTotals = walletTotalsRes.rows[0] || {};

      return {
        summary: {
          completed_purchases: Number(totals.completed_purchases || 0),
          pending_purchases: Number(totals.pending_purchases || 0),
          refunded_purchases: Number(totals.refunded_purchases || 0),
          total_credits_sold: Number(totals.total_credits_sold || 0),
          total_credits_consumed: Number(walletTotals.wallet_credits_consumed || 0),
          total_credits_reversed: Number(walletTotals.wallet_credits_reversed || 0),
          total_credits_remaining: Number(walletTotals.wallet_credits_remaining || 0),
          total_base_revenue: Number(totals.total_base_revenue || 0),
          total_gst_collected: Number(totals.total_gst_collected || 0),
          total_revenue: Number(totals.total_revenue || 0),
        },
        recent_purchases: recentRes.rows.map((r) => ({
          ...r,
          credits: Number(r.credits),
          base_amount: Number(r.base_amount),
          gst_amount: Number(r.gst_amount),
          total_amount: Number(r.total_amount),
        })),
      };
    });
  }
}
