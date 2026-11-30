import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  Shield,
  Send,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Copy,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';

export const WhatsAppServiceView: React.FC = () => {
  const { addToast } = useApp();

  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [businessAccountId, setBusinessAccountId] = useState('');
  const [webhookToken, setWebhookToken] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [isEnabled, setIsEnabled] = useState(false);
  const [status, setStatus] = useState('unconfigured');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Test notification
  const [testPhone, setTestPhone] = useState('+91 ');
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<any | null>(null);

  useEffect(() => {
    void loadConfig();
  }, []);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const cfg = await api.getWhatsAppConfig();
      if (cfg) {
        setPhoneNumberId(cfg.phone_number_id || '');
        setBusinessAccountId(cfg.business_account_id || '');
        setWebhookToken(cfg.webhook_verify_token || '');
        setWebhookUrl(cfg.webhook_url || '');
        setIsEnabled(Boolean(cfg.is_enabled));
        setStatus(cfg.status || 'unconfigured');
      }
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
      const updated = await api.updateWhatsAppConfig({
        phoneNumberId,
        businessAccountId,
        webhookVerifyToken: webhookToken,
        isEnabled,
      });
      setStatus(updated.status);
      addToast('WhatsApp Saved', 'Official WhatsApp Business credentials updated.', 'success');
    } catch (err: any) {
      addToast('Error', err.message || 'Failed to save configuration.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestNotification = async () => {
    if (!testPhone.trim() || testPhone.trim() === '+91') {
      addToast('Validation', 'Please enter a valid WhatsApp phone number.', 'error');
      return;
    }

    setSendingTest(true);
    setTestResult(null);
    try {
      const res = await api.testWhatsAppNotification(testPhone.trim());
      setTestResult(res);
      addToast('Test Message Sent', 'Secure agreement signing notification dispatched to WhatsApp.', 'success');
    } catch (err: any) {
      addToast('Dispatch Failed', err.message || 'Failed to send WhatsApp message.', 'error');
    } finally {
      setSendingTest(false);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    void navigator.clipboard.writeText(text);
    addToast('Copied', `${label} copied to clipboard.`, 'info');
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Title Bar */}
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
            <MessageSquare size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                WhatsApp Agreement Service
              </h1>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide border ${
                  status === 'connected'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40'
                    : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40'
                }`}
              >
                {status}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Official WhatsApp Business integration for instant agreement dispatch, signing links, and live signing reminders.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadConfig}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 shadow-subtle"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Security Guarantee Notice */}
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-3">
        <Shield size={18} className="text-emerald-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <strong className="text-slate-900 dark:text-white font-semibold">
            Confidentiality &amp; Link Security Rule
          </strong>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            GSIGN strictly never exposes raw confidential agreement contents or customer secrets in unencrypted WhatsApp chats. Only time-limited, cryptographically verified signing links and status receipts are dispatched to signatories.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Configuration Column */}
        <div className="lg:col-span-7">
          <form
            onSubmit={handleSaveConfig}
            className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-card space-y-4 text-xs"
          >
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              WhatsApp Business API Settings
            </h3>

            <div>
              <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                Phone Number ID (Meta Developer Portal)
              </label>
              <input
                type="text"
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                placeholder="e.g. 109283746592019"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none font-mono"
              />
            </div>

            <div>
              <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                WhatsApp Business Account ID (WABA)
              </label>
              <input
                type="text"
                value={businessAccountId}
                onChange={(e) => setBusinessAccountId(e.target.value)}
                placeholder="e.g. 984729104829103"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none font-mono"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-700 dark:text-slate-300 font-medium block">
                  Webhook URL (Copy to Meta App Settings)
                </label>
                <button
                  type="button"
                  onClick={() => copyToClipboard(webhookUrl, 'Webhook URL')}
                  className="text-brand-600 dark:text-brand-400 text-[11px] flex items-center gap-1 hover:underline"
                >
                  <Copy size={11} />
                  <span>Copy</span>
                </button>
              </div>
              <input
                type="text"
                readOnly
                value={webhookUrl}
                className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg outline-none font-mono text-slate-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-700 dark:text-slate-300 font-medium block">
                  Webhook Verification Token
                </label>
                <button
                  type="button"
                  onClick={() => copyToClipboard(webhookToken, 'Verification Token')}
                  className="text-brand-600 dark:text-brand-400 text-[11px] flex items-center gap-1 hover:underline"
                >
                  <Copy size={11} />
                  <span>Copy</span>
                </button>
              </div>
              <input
                type="text"
                value={webhookToken}
                onChange={(e) => setWebhookToken(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none font-mono text-slate-700 dark:text-slate-200"
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="wa-enabled-check"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              <label htmlFor="wa-enabled-check" className="text-slate-700 dark:text-slate-300 select-none">
                Enable automated WhatsApp signing reminders for this workspace
              </label>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold transition-colors flex items-center gap-1.5 shadow-subtle cursor-pointer"
              >
                {saving && <RefreshCw size={13} className="animate-spin" />}
                <span>Save WhatsApp Settings</span>
              </button>
            </div>
          </form>
        </div>

        {/* Live Test Notification Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-card space-y-4 text-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Dispatch Test WhatsApp Notification
            </h3>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Send a simulated or live agreement signing invitation link to verify message formatting and expiring token delivery.
            </p>

            <div>
              <label className="text-slate-700 dark:text-slate-300 font-medium block mb-1">
                Recipient Phone (+91...)
              </label>
              <input
                type="tel"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="+91 9876543210"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none font-mono"
              />
            </div>

            <button
              type="button"
              onClick={handleSendTestNotification}
              disabled={sendingTest}
              className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors flex items-center justify-center gap-1.5 shadow-subtle cursor-pointer disabled:opacity-50"
            >
              {sendingTest ? <RefreshCw size={13} className="animate-spin" /> : <Send size={13} />}
              <span>Dispatch Test Notification</span>
            </button>

            {testResult && (
              <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
                <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-semibold">
                  <CheckCircle2 size={13} />
                  <span>Dispatched Successfully</span>
                </div>
                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200/60 dark:border-emerald-800 text-[11px] font-mono text-slate-700 dark:text-slate-300 break-words leading-relaxed">
                  {testResult.message_preview}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
