import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Clock,
  FileWarning,
  Settings2,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { GlassBadge, GlassCard, GlassEmptyState } from '../ui/GlassPrimitives';

export const PendingWorkPanel: React.FC = () => {
  const { setActiveView, currentRole, addToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<any>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Notification preferences modal
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefsScope, setPrefsScope] = useState<'user' | 'company'>('user');
  const [prefsData, setPrefsData] = useState<any>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const isAdmin = currentRole === 'company_admin' || currentRole === 'super_admin' || currentRole === 'platform_owner';

  const loadSummary = async () => {
    setLoading(true);
    try {
      const data = await api.getPendingWorkSummary();
      setSummary(data);
    } catch {
      // Fail gracefully if unauthenticated or offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSummary();
  }, []);

  const openPreferences = async () => {
    setPrefsOpen(true);
    try {
      const data = await api.getNotificationPreferences();
      setPrefsData(data);
    } catch (err: any) {
      addToast('Preferences Error', err.message || 'Could not load notification preferences.', 'error');
    }
  };

  const handleSavePreferences = async () => {
    if (!prefsData) return;
    setSavingPrefs(true);
    try {
      const updated =
        prefsScope === 'company'
          ? await api.updateCompanyNotificationPreferences(prefsData.company)
          : await api.updateUserNotificationPreferences(prefsData.user || prefsData.effective);
      setPrefsData(updated);
      addToast('Preferences Saved', 'Notification reminder settings updated.', 'success');
      setPrefsOpen(false);
    } catch (err: any) {
      addToast('Save Failed', err.message || 'Could not save preferences.', 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  const counts = summary?.counts || {
    total: 0,
    pending_agreements: 0,
    awaiting_signatures: 0,
    pending_invitations: 0,
    failed_documents: 0,
    subscription_actions: 0,
    overdue: 0,
  };

  const allTasks: any[] = summary?.tasks || [];
  const filteredTasks =
    categoryFilter === 'all' ? allTasks : allTasks.filter((t) => t.category === categoryFilter);

  return (
    <GlassCard className="p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-2xl bg-violet-500/10 border border-violet-400/20 text-violet-600 dark:text-violet-400 flex items-center justify-center">
            <Bell size={17} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Pending Work &amp; Automated Reminders
              </h3>
              <GlassBadge tone={counts.overdue > 0 ? 'warning' : 'brand'}>
                {counts.total} pending
              </GlassBadge>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {summary?.last_reminder_sent
                ? `Last reminder: ${new Date(summary.last_reminder_sent).toLocaleString()}`
                : 'No reminders dispatched yet'}
              {summary?.next_reminder_scheduled &&
                ` · Next scheduled: ${new Date(summary.next_reminder_scheduled).toLocaleString()}`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void openPreferences()}
          className="glass-btn-secondary px-3.5 py-2 rounded-full text-xs shrink-0"
        >
          <Settings2 size={13} />
          <span>Reminder Preferences</span>
        </button>
      </div>

      {/* 6 Summary Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
        <div className="rounded-xl glass-surface-subtle p-3">
          <div className="text-[10px] text-slate-500">Total Pending</div>
          <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">{counts.total}</div>
        </div>
        <div className="rounded-xl glass-surface-subtle p-3">
          <div className="text-[10px] text-slate-500">Pending Agreements</div>
          <div className="mt-1 text-lg font-bold text-violet-600 dark:text-violet-400 tabular-nums">{counts.pending_agreements}</div>
        </div>
        <div className="rounded-xl glass-surface-subtle p-3">
          <div className="text-[10px] text-slate-500">Awaiting Signatures</div>
          <div className="mt-1 text-lg font-bold text-amber-600 dark:text-amber-400 tabular-nums">{counts.awaiting_signatures}</div>
        </div>
        <div className="rounded-xl glass-surface-subtle p-3">
          <div className="text-[10px] text-slate-500">Team Invitations</div>
          <div className="mt-1 text-lg font-bold text-violet-600 dark:text-violet-400 tabular-nums">{counts.pending_invitations}</div>
        </div>
        <div className="rounded-xl glass-surface-subtle p-3">
          <div className="text-[10px] text-slate-500">Failed Documents</div>
          <div className="mt-1 text-lg font-bold text-rose-600 dark:text-rose-400 tabular-nums">{counts.failed_documents}</div>
        </div>
        <div className="rounded-xl glass-surface-subtle p-3">
          <div className="text-[10px] text-slate-500">Overdue Tasks</div>
          <div className="mt-1 text-lg font-bold text-rose-600 dark:text-rose-400 tabular-nums">{counts.overdue}</div>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        {[
          { id: 'all', label: 'All Tasks' },
          { id: 'agreement', label: 'Agreements' },
          { id: 'signature', label: 'Signatures' },
          { id: 'invitation', label: 'Team Invites' },
          { id: 'document', label: 'Documents' },
          { id: 'subscription', label: 'Billing' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setCategoryFilter(f.id)}
            className={`px-3 py-1 rounded-full font-medium transition-all cursor-pointer ${
              categoryFilter === f.id
                ? 'glass-nav-active text-slate-900 dark:text-white'
                : 'glass-surface-subtle text-slate-600 dark:text-slate-300'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Task List */}
      {loading && !summary ? (
        <div className="py-6 text-center text-xs text-slate-400">Checking pending workspace tasks...</div>
      ) : filteredTasks.length === 0 ? (
        <GlassEmptyState
          icon={<CheckCircle2 size={20} />}
          title="All caught up"
          description="There are no actionable pending tasks in this category right now."
        />
      ) : (
        <div className="divide-y divide-slate-200/50 dark:divide-white/5 max-h-64 overflow-y-auto">
          {filteredTasks.slice(0, 8).map((task) => (
            <div
              key={`${task.task_type}-${task.task_id}`}
              onClick={() => setActiveView(task.target_view as any)}
              className="py-2.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 hover:bg-white/50 dark:hover:bg-white/[0.03] cursor-pointer transition-colors"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="mt-0.5 text-violet-600 dark:text-violet-400 shrink-0">
                  {task.category === 'invitation' ? (
                    <Users size={14} />
                  ) : task.category === 'document' ? (
                    <FileWarning size={14} className="text-rose-500" />
                  ) : task.is_overdue ? (
                    <AlertTriangle size={14} className="text-amber-500" />
                  ) : (
                    <Clock size={14} />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {task.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {task.description} · <span className="text-violet-600 dark:text-violet-400">{task.next_action}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {task.is_overdue && <GlassBadge tone="danger">Overdue</GlassBadge>}
                <ArrowUpRight size={14} className="text-slate-400" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Notification Preferences Modal */}
      {prefsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-3xl glass-panel-elevated p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-white/10">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Reminder &amp; Notification Preferences
              </h3>
              <button
                type="button"
                onClick={() => setPrefsOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {isAdmin && (
              <div className="inline-flex items-center gap-1 rounded-full glass-surface-subtle p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setPrefsScope('user')}
                  className={`px-3 py-1 rounded-full cursor-pointer ${
                    prefsScope === 'user' ? 'glass-nav-active' : 'text-slate-500'
                  }`}
                >
                  My Preferences
                </button>
                <button
                  type="button"
                  onClick={() => setPrefsScope('company')}
                  className={`px-3 py-1 rounded-full cursor-pointer ${
                    prefsScope === 'company' ? 'glass-nav-active' : 'text-slate-500'
                  }`}
                >
                  Company Defaults
                </button>
              </div>
            )}

            {prefsData && (
              <div className="space-y-2.5 text-xs">
                {(
                  [
                    { key: 'agreement_reminders_enabled', label: 'Agreement reminders (unsent drafts & company review)' },
                    { key: 'signature_reminders_enabled', label: 'Signature reminders (awaiting / partial signatures)' },
                    { key: 'invitation_reminders_enabled', label: 'Team invitation reminders (pending acceptance)' },
                    { key: 'document_reminders_enabled', label: 'Document-processing failure alerts' },
                    { key: 'subscription_reminders_enabled', label: 'Subscription & billing renewal notices' },
                  ] as const
                ).map((item) => {
                  const targetObj =
                    prefsScope === 'company'
                      ? prefsData.company
                      : prefsData.user || prefsData.effective;
                  const checked =
                    typeof targetObj?.[item.key] === 'boolean'
                      ? targetObj[item.key]
                      : Boolean(prefsData.effective?.[item.key]);
                  return (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl glass-surface-subtle cursor-pointer"
                    >
                      <span className="text-slate-800 dark:text-slate-200 font-medium">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const val = e.target.checked;
                          setPrefsData((prev: any) =>
                            prefsScope === 'company'
                              ? { ...prev, company: { ...prev.company, [item.key]: val } }
                              : { ...prev, user: { ...(prev.user || prev.effective), [item.key]: val } },
                          );
                        }}
                        className="accent-violet-600 h-4 w-4"
                      />
                    </label>
                  );
                })}

                {prefsScope === 'company' && (
                  <label className="flex items-center justify-between gap-3 p-3 rounded-xl glass-surface-subtle cursor-pointer">
                    <span className="text-slate-800 dark:text-slate-200 font-medium">
                      External signer automatic reminders (separate from internal emails)
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(prefsData.company?.external_signer_reminders_enabled)}
                      onChange={(e) =>
                        setPrefsData((prev: any) => ({
                          ...prev,
                          company: {
                            ...prev.company,
                            external_signer_reminders_enabled: e.target.checked,
                          },
                        }))
                      }
                      className="accent-violet-600 h-4 w-4"
                    />
                  </label>
                )}

                <div className="rounded-xl glass-surface-subtle p-3 text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-2">
                  <ShieldCheck size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Default schedule: Initial (0h), 24h, 72h, then every 7 days while actionable. Critical security and mandatory billing notices remain active per platform policy.
                  </span>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPrefsOpen(false)}
                className="glass-btn-secondary px-4 py-2 rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingPrefs || !prefsData}
                onClick={() => void handleSavePreferences()}
                className="glass-btn-primary px-5 py-2 rounded-xl text-xs"
              >
                {savingPrefs ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>
          </div>
        </div>
      )}
    </GlassCard>
  );
};
