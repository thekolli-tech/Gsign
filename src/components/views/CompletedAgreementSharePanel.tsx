import React, { useCallback, useEffect, useState } from 'react';
import { Share2, Mail, Copy, Shield, Trash2, Link2, Check } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export const CompletedAgreementSharePanel: React.FC<{ agreementId: string; agreementTitle: string }> = ({
  agreementId,
  agreementTitle,
}) => {
  const { addToast } = useApp();
  const [links, setLinks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [emailTo, setEmailTo] = useState('');
  const [emailName, setEmailName] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const [passcode, setPasscode] = useState('');
  const [expiresHours, setExpiresHours] = useState('168');
  const [maxViews, setMaxViews] = useState('');
  const [allowDownload, setAllowDownload] = useState(true);
  const [creatingLink, setCreatingLink] = useState(false);

  const loadLinks = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.listAgreementShareLinks(agreementId);
      setLinks(Array.isArray(rows) ? rows : []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [agreementId]);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  const handleCopy = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      addToast('Copied', 'Secure share link copied to clipboard.', 'success');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      addToast('Copy Failed', 'Please copy the link manually.', 'warning');
    }
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingLink(true);
    try {
      const created = await api.createAgreementShareLink(agreementId, {
        label: `Share · ${agreementTitle}`,
        allow_download: allowDownload,
        passcode: passcode.trim() || undefined,
        expires_in_hours: expiresHours ? Number(expiresHours) : undefined,
        max_views: maxViews ? Number(maxViews) : undefined,
      });
      addToast('Share Link Created', 'Secure link generated without altering signatures or certificates.', 'success');
      setPasscode('');
      if (created.share_url) {
        await navigator.clipboard.writeText(created.share_url).catch(() => undefined);
      }
      await loadLinks();
    } catch (err: any) {
      addToast('Error', err.message, 'error');
    } finally {
      setCreatingLink(false);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailTo.trim()) return;
    setSendingEmail(true);
    try {
      await api.emailCompletedAgreement(agreementId, {
        recipient_email: emailTo.trim(),
        recipient_name: emailName.trim() || undefined,
        message: emailMessage.trim() || undefined,
        expires_in_hours: expiresHours ? Number(expiresHours) : 168,
        allow_download: allowDownload,
      });
      addToast('Email Sent', `Completed agreement link sent to ${emailTo.trim()}.`, 'success');
      setEmailTo('');
      setEmailName('');
      setEmailMessage('');
      await loadLinks();
    } catch (err: any) {
      addToast('Email Failed', err.message, 'error');
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="glass-panel rounded-2xl p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
          <Share2 size={16} className="text-brand-600" /> Share &amp; Email Completed Agreement
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 font-medium">
          <Shield size={12} /> Preserves signature certificates &amp; audit trail
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={handleCreateLink} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            <Link2 size={14} className="text-brand-600" /> Generate Secure Share Link
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="block text-[11px] text-slate-500">Expires In (hours)</span>
              <input
                type="number"
                min={1}
                placeholder="168 (7 days)"
                value={expiresHours}
                onChange={(e) => setExpiresHours(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-slate-500">Max Views (Optional)</span>
              <input
                type="number"
                min={1}
                placeholder="Unlimited"
                value={maxViews}
                onChange={(e) => setMaxViews(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-slate-500">Passcode (Optional)</span>
              <input
                type="text"
                placeholder="Optional access code"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </label>
            <label className="flex items-center gap-2 pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={allowDownload}
                onChange={(e) => setAllowDownload(e.target.checked)}
              />
              <span>Allow PDF download</span>
            </label>
          </div>
          <button
            type="submit"
            disabled={creatingLink}
            className="glass-btn-primary px-4 py-2 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
          >
            {creatingLink ? 'Generating…' : 'Create & Copy Share Link'}
          </button>
        </form>

        <form onSubmit={handleSendEmail} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            <Mail size={14} className="text-brand-600" /> Email Completed Agreement
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="email"
              required
              placeholder="Recipient Email *"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              placeholder="Recipient Name (Optional)"
              value={emailName}
              onChange={(e) => setEmailName(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          <input
            placeholder="Optional message to recipient"
            value={emailMessage}
            onChange={(e) => setEmailMessage(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <button
            type="submit"
            disabled={sendingEmail}
            className="glass-btn-primary px-4 py-2 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
          >
            {sendingEmail ? 'Sending…' : 'Send Completed PDF Link via Email'}
          </button>
        </form>
      </div>

      {!loading && links.length > 0 && (
        <div className="space-y-2">
          <div className="font-semibold text-slate-700 dark:text-slate-300">Active &amp; Past Share Links</div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
            {links.map((l) => (
              <div key={l.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{l.label}</div>
                  <div className="text-[11px] text-slate-500">
                    Views: {l.view_count}{l.max_views ? `/${l.max_views}` : ''} ·
                    {l.require_passcode ? ' Passcode Protected ·' : ''}
                    {l.revoked_at ? ' Revoked' : l.expires_at ? ` Expires ${new Date(l.expires_at).toLocaleDateString()}` : ' No expiry'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!l.revoked_at && l.share_url && (
                    <button
                      type="button"
                      onClick={() => handleCopy(l.id, l.share_url)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === l.id ? <Check size={12} /> : <Copy size={12} />} Copy
                    </button>
                  )}
                  {!l.revoked_at && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.revokeAgreementShareLink(l.id);
                        addToast('Revoked', 'Share link revoked.', 'info');
                        await loadLinks();
                      }}
                      className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={12} /> Revoke
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
