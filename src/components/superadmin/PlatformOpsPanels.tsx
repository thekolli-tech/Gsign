import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  CreditCard,
  FileSignature,
  Globe,
  KeyRound,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
  Webhook,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export type OpsTab = 'overview' | 'users' | 'billing' | 'health' | 'audit';

export const PlatformOpsPanels: React.FC<{ activeTab: OpsTab }> = ({ activeTab }) => {
  const { addToast } = useApp();
  const [loading, setLoading] = useState(false);

  const [overview, setOverview] = useState<any | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [billing, setBilling] = useState<any | null>(null);
  const [health, setHealth] = useState<any | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditSearch, setAuditSearch] = useState('');

  const loadTab = async () => {
    setLoading(true);
    try {
      if (activeTab === 'overview') {
        setOverview(await api.getPlatformOpsOverview());
      } else if (activeTab === 'users') {
        setUsers(await api.listPlatformOpsUsers(userSearch));
      } else if (activeTab === 'billing') {
        setBilling(await api.getPlatformOpsBilling());
      } else if (activeTab === 'health') {
        setHealth(await api.getPlatformOpsSystemHealth());
      } else if (activeTab === 'audit') {
        setAuditLogs(await api.searchPlatformOpsAuditLogs(auditSearch));
      }
    } catch (err: any) {
      addToast('Load Failed', err.message || 'Could not load operations data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTab();
  }, [activeTab]);

  if (activeTab === 'overview') {
    const o = overview;
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Platform Overview &amp; Operational Alerts
          </h3>
          <button
            type="button"
            onClick={loadTab}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg text-xs font-medium glass-panel flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>

        {o && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl glass-panel space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Companies</span>
                  <Building2 size={14} className="text-violet-500" />
                </div>
                <div className="text-xl font-bold text-slate-900 dark:text-white">{o.tenants.total}</div>
                <div className="text-[11px] text-slate-500">
                  {o.tenants.active} active · {o.tenants.suspended} suspended
                </div>
              </div>

              <div className="p-4 rounded-xl glass-panel space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Users</span>
                  <Users size={14} className="text-emerald-500" />
                </div>
                <div className="text-xl font-bold text-slate-900 dark:text-white">{o.users.total}</div>
                <div className="text-[11px] text-slate-500">
                  {o.users.active} active · {o.users.suspended} suspended
                </div>
              </div>

              <div className="p-4 rounded-xl glass-panel space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Subscriptions &amp; MRR</span>
                  <CreditCard size={14} className="text-violet-500" />
                </div>
                <div className="text-xl font-bold text-slate-900 dark:text-white">
                  ₹{Number(o.subscriptions.mrr_inr || 0).toLocaleString('en-IN')}
                </div>
                <div className="text-[11px] text-slate-500">
                  {o.subscriptions.active} active · {o.subscriptions.expired} expired · {o.subscriptions.suspended} suspended
                </div>
              </div>

              <div className="p-4 rounded-xl glass-panel space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Agreements &amp; Credits</span>
                  <FileSignature size={14} className="text-violet-500" />
                </div>
                <div className="text-xl font-bold text-slate-900 dark:text-white">
                  {o.agreements.completed} / {o.agreements.total}
                </div>
                <div className="text-[11px] text-slate-500">
                  Credits: {o.credits.total_consumed} used / {o.credits.total_sold} sold
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-4 rounded-xl glass-panel space-y-1.5 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <CreditCard size={13} className="text-emerald-500" />
                  <span>Payments Summary</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Collected: <strong>₹{Number(o.payments.collected_inr || 0).toLocaleString('en-IN')}</strong> ({o.payments.completed_count} paid)
                </p>
                <p className="text-slate-500">
                  Failed: {o.payments.failed_count} · Pending: {o.payments.pending_count}
                </p>
              </div>

              <div className="p-4 rounded-xl glass-panel space-y-1.5 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Globe size={13} className="text-violet-500" />
                  <span>Channels &amp; Domains</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Custom Domains: {o.integrations.custom_domains_active}/{o.integrations.custom_domains_total} active ({o.integrations.custom_domains_errors} errors)
                </p>
                <p className="text-slate-500">
                  WhatsApp: {o.integrations.whatsapp_enabled_configs} enabled · {o.integrations.whatsapp_failed_messages} failed
                </p>
              </div>

              <div className="p-4 rounded-xl glass-panel space-y-1.5 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <AlertTriangle size={13} className="text-amber-500" />
                  <span>Delivery &amp; Support Alerts</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Failures: {o.integrations.webhook_failures} webhooks · {o.integrations.email_failures} emails
                </p>
                <p className="text-slate-500">
                  Pending inquiries: {o.support.pending_inquiries} · Active support sessions: {o.support.active_support_sessions}
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  if (activeTab === 'users') {
    return (
      <div className="p-5 rounded-2xl glass-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Global User Administration
          </h3>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void loadTab();
                }}
                placeholder="Search email, name, tenant..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <button
              type="button"
              onClick={loadTab}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-600 text-white cursor-pointer"
            >
              Search
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                <th className="py-2 pr-3">User</th>
                <th className="py-2 pr-3">Tenant</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-900 dark:text-white">{u.full_name || u.email}</div>
                    <div className="text-[11px] text-slate-500">{u.email}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">
                    {u.tenant_name || (u.is_super_admin ? 'Platform Root' : '—')}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{u.role_name || 'Member'}</td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        u.status === 'Suspended'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {u.status || 'Active'}
                    </span>
                  </td>
                  <td className="py-2.5 text-right space-x-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const next = u.status === 'Suspended' ? 'Active' : 'Suspended';
                        const reason = window.prompt(`Reason to ${next === 'Suspended' ? 'suspend' : 'reactivate'} ${u.email}:`, 'Platform policy review');
                        if (!reason) return;
                        try {
                          await api.updatePlatformOpsUserStatus(u.id, next, reason);
                          addToast('User Updated', `${u.email} marked ${next}.`, 'success');
                          await loadTab();
                        } catch (err: any) {
                          addToast('Action Failed', err.message, 'error');
                        }
                      }}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {u.status === 'Suspended' ? 'Reactivate' : 'Suspend'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const reason = window.prompt(`Reason to revoke active sessions for ${u.email}:`, 'Security session reset');
                        if (!reason) return;
                        try {
                          await api.revokePlatformOpsUserSessions(u.id, reason);
                          addToast('Sessions Revoked', `Active sessions reset for ${u.email}.`, 'info');
                        } catch (err: any) {
                          addToast('Reset Failed', err.message, 'error');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[11px] cursor-pointer"
                    >
                      <KeyRound size={11} />
                      <span>Reset Sessions</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (activeTab === 'billing') {
    const subs = billing?.subscriptions || [];
    const payments = billing?.payments || [];
    return (
      <div className="space-y-4">
        <div className="p-5 rounded-2xl glass-panel space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Tenant Subscriptions &amp; Manual Adjustments
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                  <th className="py-2 pr-3">Tenant</th>
                  <th className="py-2 pr-3">Plan</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Period End</th>
                  <th className="py-2 text-right">Adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {subs.map((s: any) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">{s.tenant_name}</td>
                    <td className="py-2 pr-3">{s.plan_name || '—'}</td>
                    <td className="py-2 pr-3">{s.status}</td>
                    <td className="py-2 pr-3">{s.current_period_end ? new Date(s.current_period_end).toLocaleDateString() : '—'}</td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          const daysStr = window.prompt(`Extend subscription for ${s.tenant_name} by how many days? (0 for status-only)`, '14');
                          if (daysStr === null) return;
                          const reason = window.prompt('Mandatory audit reason for manual adjustment:', 'Authorized customer support extension');
                          if (!reason) return;
                          try {
                            await api.adjustPlatformOpsSubscription(s.tenant_id, {
                              status: 'ACTIVE',
                              extendDays: Number.parseInt(daysStr, 10) || 0,
                              reason,
                            });
                            addToast('Subscription Adjusted', `Updated ${s.tenant_name} subscription.`, 'success');
                            await loadTab();
                          } catch (err: any) {
                            addToast('Adjustment Failed', err.message, 'error');
                          }
                        }}
                        className="px-2.5 py-1 rounded border border-violet-200 dark:border-violet-800 text-violet-600 dark:text-violet-300 text-[11px] cursor-pointer"
                      >
                        Extend / Activate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="p-5 rounded-2xl glass-panel space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recent Payments &amp; Gateway References (Read-Only)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                  <th className="py-2 pr-3">Tenant</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Razorpay Ref</th>
                  <th className="py-2 pr-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {payments.map((p: any) => (
                  <tr key={p.id}>
                    <td className="py-2 pr-3">{p.tenant_name || p.tenant_id}</td>
                    <td className="py-2 pr-3 font-medium">₹{Number(p.amount_inr || 0).toLocaleString('en-IN')}</td>
                    <td className="py-2 pr-3">{p.status}</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">{p.razorpay_payment_id || p.razorpay_order_id || '—'}</td>
                    <td className="py-2 pr-3">{new Date(p.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'health') {
    const h = health || {};
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl glass-panel space-y-2 text-xs">
          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Activity size={14} className="text-rose-500" />
            <span>Email Delivery Failures ({(h.email_failures || []).length})</span>
          </div>
          {(h.email_failures || []).length === 0 ? (
            <p className="text-slate-500">No failed emails recorded.</p>
          ) : (
            (h.email_failures || []).map((e: any) => (
              <div key={e.id} className="p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <div className="font-medium">{e.recipient_email} · {e.template_key}</div>
                <div className="text-[11px] text-rose-500">{e.error_message || 'Delivery failed'}</div>
              </div>
            ))
          )}
        </div>

        <div className="p-4 rounded-xl glass-panel space-y-2 text-xs">
          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <MessageSquare size={14} className="text-emerald-500" />
            <span>WhatsApp Delivery Failures ({(h.whatsapp_failures || []).length})</span>
          </div>
          {(h.whatsapp_failures || []).length === 0 ? (
            <p className="text-slate-500">No failed WhatsApp messages recorded.</p>
          ) : (
            (h.whatsapp_failures || []).map((w: any) => (
              <div key={w.id} className="p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <div className="font-medium">{w.recipient_phone_e164} · {w.template_key}</div>
                <div className="text-[11px] text-rose-500">{w.error_message || w.error_code || 'Failed'}</div>
              </div>
            ))
          )}
        </div>

        <div className="p-4 rounded-xl glass-panel space-y-2 text-xs">
          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Webhook size={14} className="text-violet-500" />
            <span>Outbound Webhook Failures ({(h.webhook_failures || []).length})</span>
          </div>
          {(h.webhook_failures || []).length === 0 ? (
            <p className="text-slate-500">No failed webhook deliveries recorded.</p>
          ) : (
            (h.webhook_failures || []).map((wh: any) => (
              <div key={wh.id} className="p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <div className="font-medium">{wh.event_type} → {wh.target_url}</div>
                <div className="text-[11px] text-rose-500">{wh.error_message || `HTTP ${wh.response_status}`}</div>
              </div>
            ))
          )}
        </div>

        <div className="p-4 rounded-xl glass-panel space-y-2 text-xs">
          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Globe size={14} className="text-amber-500" />
            <span>Custom Domain &amp; SSL Errors ({(h.domain_errors || []).length})</span>
          </div>
          {(h.domain_errors || []).length === 0 ? (
            <p className="text-slate-500">No domain or SSL errors recorded.</p>
          ) : (
            (h.domain_errors || []).map((d: any) => (
              <div key={d.id} className="p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <div className="font-mono font-medium">{d.domain} ({d.status} / SSL: {d.ssl_status})</div>
                <div className="text-[11px] text-amber-600 dark:text-amber-300">{d.last_error}</div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 rounded-2xl glass-panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
          <ShieldAlert size={15} className="text-violet-500" />
          <span>Searchable Platform Audit Logs</span>
        </h3>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={auditSearch}
            onChange={(e) => setAuditSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void loadTab();
            }}
            placeholder="Search action, actor, tenant, reason..."
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <button
            type="button"
            onClick={loadTab}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-600 text-white cursor-pointer"
          >
            Search
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
              <th className="py-2 pr-3">Timestamp</th>
              <th className="py-2 pr-3">Action</th>
              <th className="py-2 pr-3">Actor</th>
              <th className="py-2 pr-3">Tenant</th>
              <th className="py-2">Details / Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {auditLogs.map((l) => (
              <tr key={l.id}>
                <td className="py-2 pr-3 whitespace-nowrap text-[11px] text-slate-500">
                  {new Date(l.created_at).toLocaleString()}
                </td>
                <td className="py-2 pr-3 font-mono text-[11px] font-medium text-violet-600 dark:text-violet-400">
                  {l.action}
                </td>
                <td className="py-2 pr-3 text-[11px]">{l.actor_email || l.details_json?.actor_email || 'System'}</td>
                <td className="py-2 pr-3 text-[11px]">{l.tenant_name || 'Platform'}</td>
                <td className="py-2 text-[11px] text-slate-600 dark:text-slate-300 max-w-[340px] truncate">
                  {l.details_json?.reason || JSON.stringify(l.details_json || {})}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
