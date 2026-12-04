export interface RazorpayCheckoutLaunchParams {
  orderId: string;
  keyId: string;
  amountInr: number;
  planName: string;
  billingCycle: 'monthly' | 'annual';
  checkoutReference: string;
  accessToken: string;
  adminFullName: string;
  adminEmail: string;
  adminPhone?: string;
  companyName?: string;
  loadScript?: () => Promise<boolean>;
  getRazorpayConstructor?: () => any;
  verifyPayment: (payload: {
    checkout_reference: string;
    admin_email: string;
    checkout_access_token: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) => Promise<{ status?: string; awaiting_capture?: boolean; awaiting_webhook?: boolean }>;
  onBusyChange: (busy: boolean) => void;
  onStatusUpdate: (
    status: 'PAYMENT_PENDING' | 'PAYMENT_PROCESSING' | 'PAYMENT_FAILED' | 'PAYMENT_CANCELLED' | 'PAYMENT_COMPLETED',
  ) => void;
  onError: (message: string) => void;
  onToast: (title: string, message: string, type: 'success' | 'info' | 'error') => void;
}

export function loadRazorpayCheckoutScriptDefault(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }
  if ((window as any).Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean((window as any).Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export class RazorpayCheckoutController {
  private modalOpenOrLoading = false;

  isBusy(): boolean {
    return this.modalOpenOrLoading;
  }

  async open(params: RazorpayCheckoutLaunchParams): Promise<boolean> {
    if (this.modalOpenOrLoading) {
      return false;
    }
    this.modalOpenOrLoading = true;
    params.onBusyChange(true);
    params.onError('');

    try {
      const loadScript = params.loadScript ?? loadRazorpayCheckoutScriptDefault;
      const loaded = await loadScript();
      if (!loaded) {
        const msg = 'Unable to load Razorpay Checkout. Check your network connection and retry.';
        params.onError(msg);
        params.onToast('Network Error', msg, 'error');
        this.modalOpenOrLoading = false;
        params.onBusyChange(false);
        return false;
      }

      const RazorpayCtor =
        params.getRazorpayConstructor?.() ??
        (typeof window !== 'undefined' ? (window as any).Razorpay : undefined);
      if (typeof RazorpayCtor !== 'function') {
        const msg = 'Razorpay Checkout SDK is unavailable. Please refresh and try again.';
        params.onError(msg);
        params.onToast('Checkout Error', msg, 'error');
        this.modalOpenOrLoading = false;
        params.onBusyChange(false);
        return false;
      }

      const normalizedContact = (params.adminPhone || '').replace(/[^\d+]/g, '');
      const prefillContact =
        normalizedContact.replace(/\D/g, '').length >= 10
          ? normalizedContact
          : '+919900000001';
      const prefillName = (params.companyName || params.adminFullName || 'GSIGN Subscriber').trim();

      const rzp = new RazorpayCtor({
        key: params.keyId,
        amount: Math.round(params.amountInr * 100),
        currency: 'INR',
        name: 'GSIGN',
        description: `${params.planName || 'Subscription'} (${params.billingCycle})`,
        order_id: params.orderId,
        prefill: {
          name: prefillName,
          email: params.adminEmail,
          contact: prefillContact,
        },
        readonly: {
          email: Boolean(params.adminEmail),
          contact: true,
          name: Boolean(prefillName),
        },
        notes: {
          checkout_reference: params.checkoutReference,
          company_name: prefillName,
          email: params.adminEmail,
        },
        theme: {
          color: '#9E3F55',
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          params.onBusyChange(true);
          params.onError('');
          try {
            const verified = await params.verifyPayment({
              checkout_reference: params.checkoutReference,
              admin_email: params.adminEmail,
              checkout_access_token: params.accessToken,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            const nextStatus =
              (verified?.status as any) || 'PAYMENT_PROCESSING';
            params.onStatusUpdate(nextStatus);
            if (nextStatus === 'PAYMENT_COMPLETED') {
              params.onToast(
                'Payment Verified',
                'Your Razorpay payment is verified and your workspace is active!',
                'success',
              );
            } else {
              params.onToast(
                'Payment Processing',
                'Payment received and awaiting final confirmation. Click Check Payment Status shortly.',
                'info',
              );
            }
          } catch (err: any) {
            const msg = err?.message || 'Unable to verify Razorpay payment.';
            params.onError(msg);
            params.onToast('Verification Failed', msg, 'error');
          } finally {
            this.modalOpenOrLoading = false;
            params.onBusyChange(false);
          }
        },
        modal: {
          ondismiss: () => {
            this.modalOpenOrLoading = false;
            params.onBusyChange(false);
            params.onToast(
              'Checkout Cancelled',
              'Payment window was closed. You can retry Pay with Razorpay or check status.',
              'info',
            );
          },
        },
      });

      if (typeof rzp.on === 'function') {
        rzp.on('payment.failed', (failure: any) => {
          this.modalOpenOrLoading = false;
          params.onBusyChange(false);
          const desc =
            failure?.error?.description ||
            failure?.error?.reason ||
            'Payment failed in Razorpay Checkout. Please try again.';
          params.onStatusUpdate('PAYMENT_FAILED');
          params.onError(desc);
          params.onToast('Payment Failed', desc, 'error');
        });
      }

      rzp.open();
      return true;
    } catch (err: any) {
      this.modalOpenOrLoading = false;
      params.onBusyChange(false);
      const msg = err?.message || 'Unable to initialize Razorpay Checkout.';
      params.onError(msg);
      params.onToast('Checkout Error', msg, 'error');
      return false;
    }
  }
}
