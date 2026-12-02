import React, { useCallback, useEffect, useState } from 'react';
import { Rocket, Link2, CheckCircle2, X, RefreshCw, Ban } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

const STATUSES = [
  'All',
  'Not Started',
  'In Progress',
  'Awaiting Documents',
  'Awaiting Verification',
  'Ready to Join',
  'Joined',
  'On Hold',
  'Cancelled',
];

export const OnboardingView: React.FC = () => {
  const { addToast } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<any | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.listOnboardings({
        status: statusFilter === 'All' ? undefined : statusFilter,
      });
      setRows(Array.isArray(data) ? data : []);
    } catch (err: any) {
      addToast('Onboarding Error', err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, addToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (id: string) => {
    try {
      const d = await api.getOnboarding(id);
      setDetail(d);
    } catch (err: any) {
      addToast('Error', err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Rocket size={20} className="text-brand-600" />
          Employee Onboarding
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Track document collection, verification, joining confirmations, rescheduled dates, and secure employee portal links.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
              statusFilter === s
                ? 'bg-brand-600 text-white'
                : 'bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="glass-panel rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading onboarding workflows…</div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No onboarding workflows in this stage. Start onboarding from an Employee Record.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Employee</th>
                  <th className="py-3 px-4 font-semibold">Joining Date</th>
                  <th className="py-3 px-4 font-semibold">Tasks</th>
                  <th className="py-3 px-4 font-semibold">Stage</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{r.employee_name}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{r.employee_code} · {r.designation || r.department}</div>
                    </td>
                    <td className="py-3 px-4 text-[11px]">
                      {r.rescheduled_joining_date
                        ? `Rescheduled: ${String(r.rescheduled_joining_date).slice(0, 10)}`
                        : r.joining_date
                          ? String(r.joining_date).slice(0, 10)
                          : 'TBD'}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px]">
                      {r.completed_tasks || 0} / {r.total_tasks || 0}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300">
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button type="button" onClick={() => openDetail(r.id)} className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium cursor-pointer">
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detail && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl glass-panel rounded-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Onboarding — {detail.onboarding.employee_name}
                </h2>
                <p className="text-slate-500 font-mono">{detail.onboarding.employee_code} · Stage: {detail.onboarding.status}</p>
              </div>
              <button type="button" onClick={() => setDetail(null)} className="p-1 text-slate-400 hover:text-slate-600"><X size={16} /></button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  await api.updateOnboarding(detail.onboarding.id, { status: 'Joined' });
                  addToast('Joined Confirmed', 'Employee marked Joined & Active.', 'success');
                  setDetail(null);
                  await load();
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 size={13} /> Confirm Joining
              </button>
              <button
                type="button"
                onClick={async () => {
                  const dt = window.prompt('Enter rescheduled joining date (YYYY-MM-DD):');
                  if (!dt) return;
                  await api.updateOnboarding(detail.onboarding.id, { rescheduled_joining_date: dt, status: 'On Hold' });
                  await openDetail(detail.onboarding.id);
                  await load();
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium cursor-pointer"
              >
                Reschedule / Hold
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await api.regenerateOnboardingToken(detail.onboarding.id);
                  navigator.clipboard?.writeText(res.portal_url).catch(() => {});
                  addToast('Portal Link Copied', res.portal_url, 'success');
                }}
                className="px-3 py-1.5 rounded-lg border border-brand-200 text-brand-700 font-medium flex items-center gap-1 cursor-pointer"
              >
                <Link2 size={13} /> <RefreshCw size={11} /> New Portal Link
              </button>
              <button
                type="button"
                onClick={async () => {
                  await api.revokeOnboardingToken(detail.onboarding.id);
                  addToast('Revoked', 'Employee onboarding portal token revoked.', 'info');
                }}
                className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 font-medium flex items-center gap-1 cursor-pointer"
              >
                <Ban size={13} /> Revoke Link
              </button>
            </div>

            <div className="space-y-2">
              <div className="font-semibold">Onboarding Tasks</div>
              {(detail.tasks || []).map((t: any) => (
                <div key={t.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">{t.title}</div>
                    <div className="text-[11px] text-slate-500">{t.description}</div>
                  </div>
                  <select
                    value={t.status}
                    onChange={async (e) => {
                      await api.updateOnboardingTask(detail.onboarding.id, t.id, e.target.value);
                      await openDetail(detail.onboarding.id);
                      await load();
                    }}
                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="pending">pending</option>
                    <option value="submitted">submitted</option>
                    <option value="completed">completed</option>
                    <option value="skipped">skipped</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
