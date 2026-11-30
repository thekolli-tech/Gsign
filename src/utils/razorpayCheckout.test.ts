import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RazorpayCheckoutController } from './razorpayCheckout.ts';

describe('Phase 6C.3 — Frontend Razorpay Checkout Reliability', () => {
  const baseParams = () => ({
    orderId: 'order_test_1',
    keyId: 'rzp_test_123',
    amountInr: 2499,
    planName: 'Growth',
    billingCycle: 'monthly' as const,
    checkoutReference: 'CHK-2026-UI1',
    accessToken: 'tok_123',
    adminFullName: 'Alice Admin',
    adminEmail: 'alice@acme.in',
  });

  it('prevents rapid repeated Pay Now clicks and duplicate modal openings', async () => {
    const ctrl = new RazorpayCheckoutController();
    let openCalls = 0;
    const MockCtor = function (this: any) {
      this.on = () => {};
      this.open = () => {
        openCalls += 1;
      };
    };

    const p1 = ctrl.open({
      ...baseParams(),
      loadScript: async () => true,
      getRazorpayConstructor: () => MockCtor,
      verifyPayment: async () => ({ status: 'PAYMENT_COMPLETED' }),
      onBusyChange: () => {},
      onStatusUpdate: () => {},
      onError: () => {},
      onToast: () => {},
    });

    const p2 = ctrl.open({
      ...baseParams(),
      loadScript: async () => true,
      getRazorpayConstructor: () => MockCtor,
      verifyPayment: async () => ({ status: 'PAYMENT_COMPLETED' }),
      onBusyChange: () => {},
      onStatusUpdate: () => {},
      onError: () => {},
      onToast: () => {},
    });

    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1, true);
    assert.equal(r2, false);
    assert.equal(openCalls, 1);
  });

  it('handles checkout.js script loading failure safely and releases busy lock', async () => {
    const ctrl = new RazorpayCheckoutController();
    let errMsg = '';
    const busyStates: boolean[] = [];

    const ok = await ctrl.open({
      ...baseParams(),
      loadScript: async () => false,
      verifyPayment: async () => ({ status: 'PAYMENT_COMPLETED' }),
      onBusyChange: (b) => busyStates.push(b),
      onStatusUpdate: () => {},
      onError: (m) => {
        errMsg = m;
      },
      onToast: () => {},
    });

    assert.equal(ok, false);
    assert.match(errMsg, /unable to load razorpay checkout/i);
    assert.equal(ctrl.isBusy(), false);
    assert.deepEqual(busyStates, [true, false]);
  });

  it('catches Razorpay constructor failures cleanly without leaving lock stuck', async () => {
    const ctrl = new RazorpayCheckoutController();
    let errMsg = '';
    const BrokenCtor = function () {
      throw new Error('Razorpay init exploded');
    };

    const ok = await ctrl.open({
      ...baseParams(),
      loadScript: async () => true,
      getRazorpayConstructor: () => BrokenCtor,
      verifyPayment: async () => ({ status: 'PAYMENT_COMPLETED' }),
      onBusyChange: () => {},
      onStatusUpdate: () => {},
      onError: (m) => {
        errMsg = m;
      },
      onToast: () => {},
    });

    assert.equal(ok, false);
    assert.equal(errMsg, 'Razorpay init exploded');
    assert.equal(ctrl.isBusy(), false);
  });

  it('handles payment.failed event and user cancellation via ondismiss', async () => {
    const ctrl = new RazorpayCheckoutController();
    let capturedOpts: any = null;
    const listeners: Record<string, (arg: any) => void> = {};
    const statuses: string[] = [];
    let errMsg = '';

    const MockCtor = function (this: any, opts: any) {
      capturedOpts = opts;
      this.on = (evt: string, cb: (arg: any) => void) => {
        listeners[evt] = cb;
      };
      this.open = () => {};
    };

    await ctrl.open({
      ...baseParams(),
      loadScript: async () => true,
      getRazorpayConstructor: () => MockCtor,
      verifyPayment: async () => ({ status: 'PAYMENT_COMPLETED' }),
      onBusyChange: () => {},
      onStatusUpdate: (s) => statuses.push(s),
      onError: (m) => {
        errMsg = m;
      },
      onToast: () => {},
    });

    listeners['payment.failed']({ error: { description: 'Card declined by issuer' } });
    assert.equal(statuses[0], 'PAYMENT_FAILED');
    assert.equal(errMsg, 'Card declined by issuer');
    assert.equal(ctrl.isBusy(), false);

    // User dismisses modal on retry
    await ctrl.open({
      ...baseParams(),
      loadScript: async () => true,
      getRazorpayConstructor: () => MockCtor,
      verifyPayment: async () => ({ status: 'PAYMENT_COMPLETED' }),
      onBusyChange: () => {},
      onStatusUpdate: (s) => statuses.push(s),
      onError: () => {},
      onToast: () => {},
    });
    capturedOpts.modal.ondismiss();
    assert.equal(ctrl.isBusy(), false);
  });

  it('never marks PAYMENT_COMPLETED on client callback when backend returns PAYMENT_PROCESSING (delayed webhook)', async () => {
    const ctrl = new RazorpayCheckoutController();
    let capturedOpts: any = null;
    const statuses: string[] = [];
    const toasts: string[] = [];

    const MockCtor = function (this: any, opts: any) {
      capturedOpts = opts;
      this.on = () => {};
      this.open = () => {};
    };

    await ctrl.open({
      ...baseParams(),
      loadScript: async () => true,
      getRazorpayConstructor: () => MockCtor,
      verifyPayment: async () => ({ status: 'PAYMENT_PROCESSING', awaiting_webhook: true }),
      onBusyChange: () => {},
      onStatusUpdate: (s) => statuses.push(s),
      onError: () => {},
      onToast: (t) => toasts.push(t),
    });

    await capturedOpts.handler({
      razorpay_order_id: 'order_test_1',
      razorpay_payment_id: 'pay_test_1',
      razorpay_signature: 'sig_1',
    });

    assert.deepEqual(statuses, ['PAYMENT_PROCESSING']);
    assert.equal(toasts[0], 'Payment Processing');
    assert.equal(ctrl.isBusy(), false);
  });
});
