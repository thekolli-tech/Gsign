import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, CreditCard, Loader2, Sparkles, AlertCircle, Coins } from 'lucide-react';
import { api } from '../../services/api';
import { RazorpayCheckoutController } from '../../utils/razorpayCheckout';

export interface CreditPackageItem {
  code: 'single' | 'starter_pack' | 'value_pack';
  name: string;
  credits: number;
  tagline: string;
  badge?: string | null;
  base_amount: number;
  gst_rate: number;
  gst_amount: number;
  total_amount: number;
  total_paise: number;
  currency: string;
  per_credit_base_amount: number;
}

interface DocumentCreditsPanelProps {
  compact?: boolean;
  onPurchased?: () => Promise<void> | void;
}

const FALLBACK_PACKAGES: CreditPackageItem[] = [
  {
    code: 'single',
    name: 'Single',
    credits: 1,
    tagline: 'Quick top-up for one urgent agreement',
    badge: null,
    base_amount: 39,
    gst_rate: 0.18,
    gst_amount: 7.02,
    total_amount: 46.02,
    total_paise: 4602,
    currency: 'INR',
    per_credit_base_amount: 39,
  },
  {
    code: 'starter_pack',
    name: 'Starter Pack',
    credits: 5,
    tagline: 'Flexible pack for growing teams',
    badge: 'Popular',
    base_amount: 179,
    gst_rate: 0.18,
    gst_amount: 32.22,
    total_amount: 211.22,
    total_paise: 21122,
    currency: 'INR',
    per_credit_base_amount: 35.8,
  },
  {
    code: 'value_pack',
    name: 'Value Pack',
    credits: 10,
    tagline: 'Lowest cost per document credit',
    badge: 'Best Value',
    base_amount: 289,
    gst_rate: 0.18,
    gst_amount: 52.02,
    total_amount: 341.02,
    total_paise: 34102,
    currency: 'INR',
    per_credit_base_amount: 28.9,
  },
];

export const DocumentCreditsPanel: React.FC<DocumentCreditsPanelProps> = ({
  compact = false,
  onPurchased,
}) => {
  const [packages, setPackages] = useState<CreditPackageItem[]>(FALLBACK_PACKAGES);
  const [buyingCode, setBuyingCode] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const razorpayRef = useRef<RazorpayCheckoutController | null>(null);

  if (!razorpayRef.current) {
    razorpayRef.current = new RazorpayCheckoutController();
  }

  useEffect(() => {
    let active = true;
    api
      .getDocumentCreditPackages()
      .then((res) => {
        if (active && Array.isArray(res?.packages) && res.packages.length > 0) {
          setPackages(res.packages);
        }
      })
      .catch(() => {
        // Fallback packages match server pricing deterministically
      });
    return () => {
      active = false;
    };
  }, []);

  const handleBuy = async (pkg: CreditPackageItem) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setBuyingCode(pkg.code);

    try {
      const init = await api.initiateDocumentCreditCheckout(pkg.code);
      const ctrl = razorpayRef.current;
      if (!ctrl || !init?.razorpay?.order_id || !init?.razorpay?.key_id) {
        throw new Error('Unable to initialize Razorpay checkout.');
      }

      await ctrl.open({
        keyId: init.razorpay.key_id,
        orderId: init.razorpay.order_id,
        amountInr: init.package?.total_amount ?? pkg.total_amount,
        planName: `${pkg.name} (${pkg.credits} Document Credit${pkg.credits > 1 ? 's' : ''})`,
        billingCycle: 'monthly',
        checkoutReference: init.checkout_reference,
        accessToken: '',
        adminFullName: init.razorpay.prefill?.name || 'Workspace Admin',
        adminEmail: init.razorpay.prefill?.email || '',
        companyName: init.razorpay.prefill?.name || 'GSIGN Workspace',
        verifyPayment: async (payload) => {
          const verified = await api.verifyDocumentCreditCheckout({
            checkout_reference: init.checkout_reference,
            razorpay_order_id: payload.razorpay_order_id,
            razorpay_payment_id: payload.razorpay_payment_id,
            razorpay_signature: payload.razorpay_signature,
          });
          return {
            status: verified?.status || 'PAYMENT_COMPLETED',
            awaiting_capture: verified?.awaiting_capture,
            awaiting_webhook: verified?.awaiting_webhook,
          };
        },
        onBusyChange: (busy) => {
          if (!busy) setBuyingCode(null);
        },
        onStatusUpdate: async (status) => {
          if (status === 'PAYMENT_COMPLETED') {
            setStatusMessage(
              `${pkg.credits} document credit${pkg.credits > 1 ? 's' : ''} added to your workspace!`,
            );
            setBuyingCode(null);
            if (onPurchased) {
              await onPurchased();
            }
          }
        },
        onError: (msg) => {
          setErrorMessage(msg);
          setBuyingCode(null);
        },
        onToast: (title, message, type) => {
          if (type === 'error') {
            setErrorMessage(message);
          } else if (type === 'success') {
            setStatusMessage(`${title}: ${message}`);
          }
        },
      });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to start credit purchase.');
      setBuyingCode(null);
    }
  };

  return (
    <div className="space-y-3">
      {statusMessage && (
        <div className="p-3 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 size={15} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertCircle size={15} className="shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-3 gap-2.5' : 'md:grid-cols-3 gap-4'}`}>
        {packages.map((pkg) => {
          const isPopular = pkg.code === 'starter_pack';
          const isBestValue = pkg.code === 'value_pack';
          const isBuying = buyingCode === pkg.code;

          return (
            <div
              key={pkg.code}
              className={`relative rounded-2xl border transition-all flex flex-col justify-between ${
                compact ? 'p-3.5' : 'p-5'
              } ${
                isBestValue
                  ? 'bg-gradient-to-br from-violet-50/90 via-white/85 to-violet-50/85 dark:from-violet-950/50 dark:via-slate-900/70 dark:to-violet-950/40 border-violet-300/80 dark:border-violet-700/70 shadow-subtle'
                  : 'bg-white/75 dark:bg-slate-900/55 border-slate-200/80 dark:border-slate-700/70 backdrop-blur-md'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Coins size={compact ? 14 : 16} className="text-violet-600 dark:text-violet-400" />
                    <span className="font-semibold text-slate-900 dark:text-white text-sm">
                      {pkg.name}
                    </span>
                  </div>
                  {pkg.badge && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        isBestValue
                          ? 'bg-violet-100/90 text-violet-700 border-violet-200 dark:bg-violet-900/60 dark:text-violet-300 dark:border-violet-700'
                          : isPopular
                          ? 'bg-violet-100/90 text-violet-700 border-violet-200 dark:bg-violet-900/60 dark:text-violet-300 dark:border-violet-700'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {pkg.badge}
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex items-baseline gap-1.5">
                  <span className={`${compact ? 'text-xl' : 'text-2xl'} font-bold text-slate-900 dark:text-white`}>
                    ₹{pkg.base_amount.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    + ₹{pkg.gst_amount.toFixed(2)} GST
                  </span>
                </div>

                <div className="mt-1 text-xs font-medium text-violet-700 dark:text-violet-300 flex items-center gap-1">
                  <Sparkles size={12} />
                  <span>
                    {pkg.credits} Document Credit{pkg.credits > 1 ? 's' : ''} (₹{pkg.per_credit_base_amount.toFixed(pkg.per_credit_base_amount % 1 === 0 ? 0 : 2)}/doc)
                  </span>
                </div>

                {!compact && (
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {pkg.tagline}
                  </p>
                )}

                <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/60 text-[11px] text-slate-600 dark:text-slate-300 flex items-center justify-between">
                  <span>Total payable (incl. 18% GST)</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    ₹{pkg.total_amount.toFixed(2)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={Boolean(buyingCode)}
                onClick={() => handleBuy(pkg)}
                className={`mt-3 w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all disabled:opacity-60 ${
                  isBestValue
                    ? 'bg-gradient-to-r from-violet-600 to-violet-600 hover:from-violet-700 hover:to-violet-700 text-white shadow-sm'
                    : 'bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900'
                }`}
              >
                {isBuying ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <CreditCard size={13} />
                    <span>Buy {pkg.credits} Credit{pkg.credits > 1 ? 's' : ''}</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        One-time purchase • 18% GST applied • Credits never expire on monthly plan resets and your existing subscription remains unchanged.
      </p>
    </div>
  );
};
