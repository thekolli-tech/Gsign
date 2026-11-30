import React from 'react';
import { AlertTriangle, CreditCard, LogOut, RefreshCw } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const SubscriptionExpiredView: React.FC = () => {
  const { entitlements, setActiveView, logout, currentUser } = useApp();

  const planName = entitlements?.plan_name || 'Workspace Subscription';
  const status = entitlements?.status || 'EXPIRED';
  const expiredAt = entitlements?.current_period_end
    ? new Date(entitlements.current_period_end).toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : '—';

  return (
    <div className="max-w-2xl mx-auto my-8 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-card space-y-6">
      <div className="flex items-start gap-4">
        <div className="h-12 w-12 shrink-0 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
          <AlertTriangle size={24} />
        </div>
        <div className="space-y-1">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
            Subscription {status}
          </span>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Paid Workspace Access Suspended
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Your subscription for <strong>{currentUser?.tenantName || 'this workspace'}</strong> is no longer active. All existing documents, signed agreements, audit trails, and invoices are preserved safely.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <div className="text-slate-500">Previous Plan</div>
          <div className="mt-1 font-semibold text-slate-900 dark:text-white">{planName}</div>
        </div>
        <div>
          <div className="text-slate-500">Subscription Status</div>
          <div className="mt-1 font-semibold text-rose-600 dark:text-rose-400">{status}</div>
        </div>
        <div>
          <div className="text-slate-500">Expiration Date</div>
          <div className="mt-1 font-semibold text-slate-900 dark:text-white">{expiredAt}</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setActiveView('subscription')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition-colors shadow-subtle"
        >
          <RefreshCw size={14} />
          <span>Renew or Upgrade Plan</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveView('subscription')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold transition-colors"
        >
          <CreditCard size={14} />
          <span>View Payment &amp; Invoice History</span>
        </button>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-xs font-medium transition-colors"
        >
          <LogOut size={14} />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
};
