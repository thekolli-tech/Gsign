import React, { useEffect, useState } from 'react';
import {
  MessageSquare,
  Shield,
  Send,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Copy,
  FileText,
  Clock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';

export const WhatsAppServiceView: React.FC = () => {
  const { addToast } = useApp();

  const [tab, setTab] = useState<'config' | 'templates' | 'history'>('config');

  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [businessAccountId, setBusinessAccountId] = useState('');
  const [webhookToken, setWebhookToken] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [apiVersion, setApiVersion] = useState('v21.0');
  const [accessToken, setAccessToken] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [accessTokenConfigured, setAccessTokenConfigured] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);
  const [status, setStatus] = useState('unconfigured');

  const [notifyOnSent, setNotifyOnSent] = useState(true);
  const [notifyOnViewed, setNotifyOnViewed] = useState(true);
  const [notifyOnSigned, setNotifyOnSigned] = useState(true);
  const [notifyOnCompleted, setNotifyOnCompleted] = useState(true);
  const [notifyOnRejected, setNotifyOnRejected] = useState(true);
  const [fallbackToEmail, setFallbackToEmail] = useState(true);

  const [templates, setTemplates] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testPhone, setTestPhone] = useState('+91 ');
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<any | null>(null);

  useEffect(() => {
    void loadAll();
  }, []);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cfg, tpls, msgs] = await Promise.all([
        api.getWhatsAppConfig(),
        api.getWhatsAppTemplates().catch(() => []),
        api.getWhatsAppMessages().catch(() => []),
      ]);
      if (cfg) {
        setPhoneNumberId(cfg.phone_number_id || '');
        setBusinessAccountId(cfg.business_account_id || '');
        setWebhookToken(cfg.webhook_verify_token || '');
        setWebhookUrl(cfg.webhook_url || '');
        setApiVersion(cfg.api_version || 'v21.0');
        setAccessTokenConfigured(Boolean(cfg.access_token_configured));
        setIsEnabled(Boolean(cfg.is_enabled));
        setStatus(cfg.status || 'unconfigured');
        setNotifyOnSent(cfg.notify_on_sent !== false);
        setNotifyOnViewed(cfg.notify_on_viewed !== false);
        setNotifyOnSigned(cfg.notify_on_signed !== false);
        setNotifyOnCompleted(cfg.notify_on_completed !== false);
        setNotifyOnRejected(cfg.notify_on_rejected !== false);
        setFallbackToEmail(cfg.fallback_to_email !== false);
      }
      setTemplates(tpls);
      setMessages(msgs);
    } catch (err: any) {
      addToast('WhatsApp Service', err.message || 'Failed to load configuration.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateWhatsAppConfig({
        phoneNumberId,
        businessAccountId,
        webhookVerifyToken: webhookToken,
        apiVersion,
        accessToken: accessToken.trim() || undefined,
        appSecret: appSecret.trim() || undefined,
        isEnabled,
        notifyOnSent,
        notifyOnViewed,
        notifyOnSigned,
        notifyOnCompleted,
        notifyOnRejected,
        fallbackToEmail,
      } as any);
      setAccessToken('');
      setAppSecret('');
      addToast('Saved', 'WhatsApp Business configuration updated.', 'success');
      await loadAll();
    } catch (err: any) {
      addToast('Save Failed', err?.message || 'Unable to save configuration.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingTest(true);
    setTestResult(null);
    try {
      const res = await api.testWhatsAppNotification(testPhone);
      setTestResult(res);
      if (res.delivered) {
        addToast('Test Sent', `WhatsApp message dispatched to ${res.recipient}.`, 'success');
      } else {
        addToast(
          'Not Delivered',
          res.error_message || 'Meta configuration or approved template is missing.',
          'warning',
        );
      }
      await loadAll();
    } catch (err: any) {
      addToast('Test Failed', err?.message || 'Invalid phone number or provider error.', 'error');
    } finally {
      setSendingTest(false);
    }
  };

  const hasApprovedTemplates = templates.some((t) => t.approval_status === 'approved');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare size={20} className="text-emerald-600 dark:text-emerald-400" />
            <span>WhatsApp Business Cloud API</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Official Meta Cloud API integration for agreement signing links, reminders, and delivery tracking.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase ${
              status === 'connected' && accessTokenConfigured
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300'
            }`}
          >
            {status === 'connected' && accessTokenConfigured ? 'Connected' : 'Setup Required'}
          </span>

          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs">
            {(['config', 'templates', 'history'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`px-3 py-1 rounded-lg capitalize font-medium ${
                  tab === t
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {(!accessTokenConfigured || !hasApprovedTemplates) && (
        <div className="p-3.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <AlertCircle size={16} className="shrink-0 mt-0.5 text-amber-600" />
          <div>
            <strong>Meta Setup Notice:</strong>{' '}
            {!accessTokenConfigured
              ? 'Meta WhatsApp Cloud API Access Token & Phone Number ID are not configured yet. Email fallback remains active.'
              : 'Mark your Meta-approved templates as Approved in the Templates tab before dispatching live WhatsApp template messages.'}
          </div>
        </div>
      )}

      {tab === 'config' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveConfig} className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4 text-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Shield size={15} className="text-violet-600" />
              <span>Meta Cloud API Credentials &amp; Preferences</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold block mb-1">Phone Number ID</label>
                <input
                  type="text"
                  value={phoneNumberId}
                  onChange={(e) => setPhoneNumberId(e.target.value)}
                  placeholder="e.g. 102938475612345"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">WhatsApp Business Account ID</label>
                <input
                  type="text"
                  value={businessAccountId}
                  onChange={(e) => setBusinessAccountId(e.target.value)}
                  placeholder="e.g. 987654321098765"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">
                  Permanent Access Token {accessTokenConfigured && <span className="text-emerald-600">(Configured)</span>}
                </label>
                <input
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder={accessTokenConfigured ? '•••••••• (leave blank to keep)' : 'EAAG...'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Meta App Secret (Webhook HMAC)</label>
                <input
                  type="password"
                  value={appSecret}
                  onChange={(e) => setAppSecret(e.target.value)}
                  placeholder="Used to verify X-Hub-Signature-256"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Graph API Version</label>
                <input
                  type="text"
                  value={apiVersion}
                  onChange={(e) => setApiVersion(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Webhook Verify Token</label>
                <input
                  type="text"
                  value={webhookToken}
                  onChange={(e) => setWebhookToken(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
            </div>

            {webhookUrl && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase font-semibold text-slate-400">Meta Webhook Callback URL</div>
                  <div className="font-mono text-[11px] truncate text-slate-700 dark:text-slate-300">{webhookUrl}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(webhookUrl);
                    addToast('Copied', 'Webhook callback URL copied.', 'info');
                  }}
                  className="p-1.5 text-slate-500 hover:text-violet-600"
                >
                  <Copy size={14} />
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {[
                { label: 'Enable WhatsApp', val: isEnabled, set: setIsEnabled },
                { label: 'Email Fallback', val: fallbackToEmail, set: setFallbackToEmail },
                { label: 'Notify on Sent', val: notifyOnSent, set: setNotifyOnSent },
                { label: 'Notify on Viewed', val: notifyOnViewed, set: setNotifyOnViewed },
                { label: 'Notify on Signed', val: notifyOnSigned, set: setNotifyOnSigned },
                { label: 'Notify on Completed', val: notifyOnCompleted, set: setNotifyOnCompleted },
              ].map((opt) => (
                <label key={opt.label} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={opt.val} onChange={(e) => opt.set(e.target.checked)} />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={saving || loading}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </form>

          <form onSubmit={handleTest} className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4 text-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Send size={15} className="text-emerald-600" />
              <span>Test WhatsApp Dispatch</span>
            </h3>
            <p className="text-slate-500 dark:text-slate-400">
              Send a live template test message via Meta Cloud API to verify Phone Number ID, Access Token, and template approval.
            </p>
            <div>
              <label className="font-semibold block mb-1">Recipient Phone (E.164)</label>
              <input
                type="tel"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="+919876543210"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={sendingTest}
              className="w-full py-2 rounded-xl bg-slate-900 text-white font-semibold disabled:opacity-60"
            >
              {sendingTest ? 'Dispatching...' : 'Send Test Template Message'}
            </button>

            {testResult && (
              <div
                className={`p-3 rounded-xl border ${
                  testResult.delivered
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                <div className="font-semibold flex items-center gap-1.5">
                  {testResult.delivered ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                  <span>Status: {testResult.status}</span>
                </div>
                {testResult.error_message && (
                  <p className="mt-1 text-[11px]">{testResult.error_message}</p>
                )}
              </div>
            )}
          </form>
        </div>
      )}

      {tab === 'templates' && (
        <div className="glass-panel rounded-2xl p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText size={15} className="text-violet-600" />
              <span>Meta Approved Message Templates</span>
            </h3>
            <span className="text-[11px] text-slate-500">
              Only templates marked Approved in Meta Business Manager can be sent outside the 24h window.
            </span>
          </div>

          <div className="space-y-3">
            {templates.map((tpl) => (
              <div
                key={tpl.template_key}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white">{tpl.template_key}</span>
                    <span className="ml-2 font-mono text-[11px] text-slate-500">
                      ({tpl.meta_template_name})
                    </span>
                  </div>
                  <select
                    value={tpl.approval_status}
                    onChange={async (e) => {
                      await api.upsertWhatsAppTemplate({
                        ...tpl,
                        approval_status: e.target.value,
                      });
                      addToast('Template Updated', `${tpl.template_key} marked ${e.target.value}.`, 'success');
                      await loadAll();
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium"
                  >
                    <option value="pending">Pending Meta Approval</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{tpl.body_preview}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="glass-panel rounded-2xl p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock size={15} className="text-violet-600" />
              <span>WhatsApp Delivery History ({messages.length})</span>
            </h3>
            <button
              type="button"
              onClick={loadAll}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-1"
            >
              <RefreshCw size={12} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-[11px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2 pr-3">Phone</th>
                  <th className="py-2 pr-3">Template</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Error</th>
                  <th className="py-2 pr-3">Sent At</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {messages.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No WhatsApp messages dispatched yet.
                    </td>
                  </tr>
                ) : (
                  messages.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2 pr-3 font-mono">{m.recipient_phone_e164}</td>
                      <td className="py-2 pr-3">{m.template_key}</td>
                      <td className="py-2 pr-3 font-semibold uppercase text-[10px]">{m.status}</td>
                      <td className="py-2 pr-3 text-rose-600 max-w-[200px] truncate">{m.error_message || '—'}</td>
                      <td className="py-2 pr-3 text-slate-500">{new Date(m.created_at).toLocaleString()}</td>
                      <td className="py-2">
                        {m.status === 'failed' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.retryWhatsAppMessage(m.id);
                              await loadAll();
                            }}
                            className="text-violet-600 hover:underline font-medium"
                          >
                            Retry
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
