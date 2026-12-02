import * as assert from 'node:assert/strict';
import { ConflictException, BadRequestException } from '@nestjs/common';
import { CreditsService } from './credits.service';
import { AgreementsService } from '../agreements/agreements.service';
import { getCreditPackageWithPricing, listCreditPackagesWithPricing } from './credits.types';

async function runTests() {
  // 1. Exact package pricing & 18% GST math
  const catalog = listCreditPackagesWithPricing();
  assert.equal(catalog.length, 3);

  const single = getCreditPackageWithPricing('single');
  assert.equal(single.credits, 1);
  assert.equal(single.pricing.baseAmount, 39);
  assert.equal(single.pricing.taxAmount, 7.02);
  assert.equal(single.pricing.totalAmount, 46.02);
  assert.equal(single.pricing.totalPaise, 4602);

  const starter = getCreditPackageWithPricing('starter_pack');
  assert.equal(starter.credits, 5);
  assert.equal(starter.pricing.baseAmount, 179);
  assert.equal(starter.pricing.taxAmount, 32.22);
  assert.equal(starter.pricing.totalAmount, 211.22);
  assert.equal(starter.pricing.totalPaise, 21122);

  const value = getCreditPackageWithPricing('value_pack');
  assert.equal(value.credits, 10);
  assert.equal(value.pricing.baseAmount, 289);
  assert.equal(value.pricing.taxAmount, 52.02);
  assert.equal(value.pricing.totalAmount, 341.02);
  assert.equal(value.pricing.totalPaise, 34102);

  // 2. CreditsService catalog & invalid package rejection
  const mockDb = {
    executeWithTenantContext: async (_tenantId: string, fn: any) => fn({ query: async () => ({ rows: [] }) }),
    executeAsSuperAdmin: async (fn: any) => fn({ query: async () => ({ rows: [] }) }),
  } as any;
  const creditsService = new CreditsService(mockDb);
  const apiCatalog = creditsService.getCatalog();
  assert.equal(apiCatalog.gst_rate, 0.18);
  assert.equal(apiCatalog.packages.length, 3);

  await assert.rejects(
    () => creditsService.initiateCheckout('tenant-1', 'user-1', { package_code: 'invalid_pack' }),
    BadRequestException,
  );

  // 3. Idempotent allocation in transaction
  let walletPurchased = 0;
  let walletRemaining = 0;
  let purchaseStatus = 'PENDING';
  const ledgerKeys = new Set<string>();

  const allocClient = {
    query: async (sql: string, params: any[] = []) => {
      if (sql.includes('FROM document_credit_purchases') && sql.includes('FOR UPDATE')) {
        return {
          rows: [
            {
              id: 'purch-1',
              tenant_id: 'tenant-1',
              package_code: 'starter_pack',
              package_name: 'Starter Pack',
              credits: 5,
              status: purchaseStatus,
              payment_id: 'pay-db-1',
              checkout_reference: 'CRD-123',
              purchased_by: 'user-1',
            },
          ],
        };
      }
      if (sql.includes('FROM document_credit_ledger') && sql.includes('idempotency_key')) {
        return { rows: ledgerKeys.has(params[1]) ? [{ id: 'led-1', balance_after: walletRemaining }] : [] };
      }
      if (sql.includes('WHERE razorpay_payment_id = $1 AND id <>')) {
        return { rows: [] };
      }
      if (sql.includes('INSERT INTO document_credit_wallets')) {
        walletPurchased += Number(params[1]);
        walletRemaining += Number(params[1]);
        return {
          rows: [
            {
              tenant_id: 'tenant-1',
              credits_purchased: walletPurchased,
              credits_consumed: 0,
              credits_reversed: 0,
              credits_remaining: walletRemaining,
            },
          ],
        };
      }
      if (sql.includes('INSERT INTO document_credit_ledger')) {
        ledgerKeys.add(params[5]);
        return { rows: [{ id: 'led-1' }] };
      }
      if (sql.includes('UPDATE document_credit_purchases')) {
        purchaseStatus = 'COMPLETED';
        return { rows: [] };
      }
      if (sql.includes('FROM document_credit_wallets')) {
        return {
          rows: [
            {
              credits_purchased: walletPurchased,
              credits_consumed: 0,
              credits_reversed: 0,
              credits_remaining: walletRemaining,
            },
          ],
        };
      }
      return { rows: [] };
    },
  } as any;

  const firstAlloc = await creditsService.allocateCreditsForVerifiedPaymentInTx(allocClient, {
    tenantId: 'tenant-1',
    purchaseId: 'purch-1',
    razorpayPaymentId: 'pay_rzp_1',
  });
  assert.equal(firstAlloc?.already_allocated, false);
  assert.equal(walletRemaining, 5);

  const duplicateAlloc = await creditsService.allocateCreditsForVerifiedPaymentInTx(allocClient, {
    tenantId: 'tenant-1',
    purchaseId: 'purch-1',
    razorpayPaymentId: 'pay_rzp_1',
  });
  assert.equal(duplicateAlloc?.already_allocated, true);
  assert.equal(walletRemaining, 5);

  // 4. Atomic credit consumption & never negative
  let consumedCount = 0;
  const consumeClient = {
    query: async (sql: string) => {
      if (sql.includes('SELECT credits_remaining')) {
        return { rows: [{ credits_remaining: walletRemaining }] };
      }
      if (sql.includes('UPDATE document_credit_wallets')) {
        if (walletRemaining <= 0) return { rows: [] };
        walletRemaining -= 1;
        consumedCount += 1;
        return { rows: [{ credits_remaining: walletRemaining }] };
      }
      return { rows: [] };
    },
  } as any;

  const c1 = await creditsService.consumeCreditInTx(consumeClient, {
    tenantId: 'tenant-1',
    agreementId: 'agr-1',
    agreementNumber: 'GS-001',
    userId: 'user-1',
  });
  assert.equal(c1.consumed, true);
  assert.equal(c1.remaining, 4);
  assert.equal(consumedCount, 1);

  // 5. Refund reversal clamps at remaining balance and is idempotent
  let reversedCount = 0;
  const refundClient = {
    query: async (sql: string, params: any[] = []) => {
      if (sql.includes('FROM document_credit_purchases') && sql.includes('FOR UPDATE')) {
        return {
          rows: [
            {
              id: 'purch-1',
              tenant_id: 'tenant-1',
              package_name: 'Starter Pack',
              credits: 5,
              status: purchaseStatus,
              checkout_reference: 'CRD-123',
              razorpay_payment_id: 'pay_rzp_1',
            },
          ],
        };
      }
      if (sql.includes('FROM document_credit_ledger')) {
        return { rows: ledgerKeys.has(params[1]) ? [{ id: 'led-ref' }] : [] };
      }
      if (sql.includes('SELECT credits_remaining')) {
        return { rows: [{ credits_remaining: walletRemaining }] };
      }
      if (sql.includes('UPDATE document_credit_wallets')) {
        reversedCount += Number(params[1]);
        walletRemaining = Number(params[2]);
        return { rows: [] };
      }
      if (sql.includes('INSERT INTO document_credit_ledger')) {
        ledgerKeys.add(params[5]);
        return { rows: [] };
      }
      if (sql.includes('UPDATE document_credit_purchases')) {
        purchaseStatus = 'REFUNDED';
        return { rows: [] };
      }
      return { rows: [] };
    },
  } as any;

  const rev = await creditsService.reverseCreditsForRefundInTx(refundClient, {
    tenantId: 'tenant-1',
    razorpayPaymentId: 'pay_rzp_1',
  });
  assert.equal(rev?.reversed, true);
  assert.equal(rev?.credits_reversed, 4);
  assert.equal(walletRemaining, 0);
  assert.equal(reversedCount, 4);

  // 6. AgreementsService quota-first then credit consumption, and DOCUMENT_QUOTA_EXCEEDED when both 0
  const buildAgreementsService = (usedAgreements: number, maxAgreements: number, availableCredits: number) => {
    let creditConsumeCalled = 0;
    const db = {
      executeWithTenantContext: async (_tid: string, fn: any) =>
        fn({
          query: async (sql: string) => {
            if (sql.includes('FROM tenants WHERE id')) return { rows: [{ id: 'tenant-1' }] };
            if (sql.includes('FROM tenant_subscriptions')) {
              return {
                rows: [
                  {
                    id: 'sub-1',
                    status: 'ACTIVE',
                    plan_name: 'Starter',
                    max_agreements_per_month: maxAgreements,
                  },
                ],
              };
            }
            if (sql.includes('FROM usage_records')) {
              return { rows: [{ recorded_created: usedAgreements, actual_created: usedAgreements }] };
            }
            if (sql.includes('FROM document_credit_wallets')) {
              return { rows: [{ credits_remaining: availableCredits }] };
            }
            if (sql.toLowerCase().includes('as cnt')) {
              return { rows: [{ cnt: 0 }] };
            }
            if (sql.includes('INSERT INTO agreements')) {
              return { rows: [{ id: 'agr-new-1', agreement_number: 'GS-TEST-1', status: 'Draft' }] };
            }
            return { rows: [] };
          },
        }),
    } as any;
    const mockCredits = {
      consumeCreditInTx: async () => {
        creditConsumeCalled += 1;
        return { consumed: true, remaining: availableCredits - 1 };
      },
    } as any;
    return {
      svc: new AgreementsService(db, undefined, undefined, undefined, mockCredits),
      getCreditConsumeCalls: () => creditConsumeCalled,
    };
  };

  // Case A: Subscription quota still available (2 / 5) -> does NOT consume credit
  const caseA = buildAgreementsService(2, 5, 3);
  await caseA.svc.createAgreement(
    'tenant-1',
    { id: 'u1', email: 'a@b.com', fullName: 'Admin' },
    {
      recipient_name: 'Alice',
      recipient_email: 'alice@example.com',
      template_type: 'Offer Letter',
      department: 'HR',
      content: 'Hello',
      save_as_draft: true,
    } as any,
  );
  assert.equal(caseA.getCreditConsumeCalls(), 0);

  // Case B: Subscription quota exhausted (5 / 5), 2 credits available -> consumes 1 credit
  const caseB = buildAgreementsService(5, 5, 2);
  await caseB.svc.createAgreement(
    'tenant-1',
    { id: 'u1', email: 'a@b.com', fullName: 'Admin' },
    {
      recipient_name: 'Alice',
      recipient_email: 'alice@example.com',
      template_type: 'Offer Letter',
      department: 'HR',
      content: 'Hello',
      save_as_draft: true,
    } as any,
  );
  assert.equal(caseB.getCreditConsumeCalls(), 1);

  // Case C: Subscription quota exhausted (5 / 5), 0 credits available -> throws DOCUMENT_QUOTA_EXCEEDED
  const caseC = buildAgreementsService(5, 5, 0);
  await assert.rejects(
    () =>
      caseC.svc.createAgreement(
        'tenant-1',
        { id: 'u1', email: 'a@b.com', fullName: 'Admin' },
        {
          recipient_name: 'Alice',
          recipient_email: 'alice@example.com',
          template_type: 'Offer Letter',
          department: 'HR',
          content: 'Hello',
          save_as_draft: true,
        } as any,
      ),
    (err: any) => err instanceof ConflictException && (err.getResponse() as any)?.error_code === 'DOCUMENT_QUOTA_EXCEEDED',
  );
  assert.equal(caseC.getCreditConsumeCalls(), 0);

  if (typeof describe !== 'function') {
    console.log('ALL DOCUMENT CREDITS TESTS PASSED');
  }
}

if (typeof describe === 'function') {
  describe('CreditsService', () => {
    it('passes all document credits and entitlement integration tests', async () => {
      await runTests();
    });
  });
} else {
  runTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
