import React, { useCallback, useEffect, useState } from 'react';
import { Check, Download, FileEdit, History, Paperclip, X } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

interface AgreementModificationsPanelProps {
  agreementId: string;
  agreementStatus: string;
  agreementContent: string;
  onAgreementUpdated?: () => Promise<void> | void;
}

export const AgreementModificationsPanel: React.FC<AgreementModificationsPanelProps> = ({
  agreementId,
  agreementStatus,
  agreementContent,
  onAgreementUpdated,
}) => {
  const { addToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentVersion, setCurrentVersion] = useState(1);
  const [requests, setRequests] = useState<any[]>([]);
  const [versions, setVersions] = useState<any[]>([]);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [editedContent, setEditedContent] = useState(agreementContent);
  const [ownerResponse, setOwnerResponse] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAgreementModificationRequests(agreementId);
      setCurrentVersion(Number(data?.current_version || 1));
      setRequests(Array.isArray(data?.modification_requests) ? data.modification_requests : []);
      setVersions(Array.isArray(data?.versions) ? data.versions : []);
    } catch (err: any) {
      setError(err.message || 'Unable to load modification requests.');
    } finally {
      setLoading(false);
    }
  }, [agreementId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    setEditedContent(agreementContent);
  }, [agreementContent]);

  const canModify = !['Completed', 'Cancelled', 'Rejected', 'Expired'].includes(agreementStatus);

  const handleApproveAndApply = async (requestId: string, applyCorrection: boolean) => {
    setBusy(true);
    try {
      await api.approveModificationRequest(agreementId, requestId, {
        owner_response: ownerResponse.trim() || undefined,
        apply_correction: applyCorrection,
        updated_content: applyCorrection ? editedContent : undefined,
      });
      addToast(
        applyCorrection ? 'Correction Applied' : 'Request Approved',
        applyCorrection
          ? 'New agreement version published; previous version preserved.'
          : 'Modification request marked approved.',
        'success',
      );
      setActiveRequestId(null);
      setOwnerResponse('');
      await loadData();
      await onAgreementUpdated?.();
    } catch (err: any) {
      addToast('Action Failed', err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (requestId: string) => {
    if (rejectReason.trim().length < 3) {
      addToast('Reason Required', 'Please enter a rejection reason.', 'warning');
      return;
    }
    setBusy(true);
    try {
      await api.rejectModificationRequest(agreementId, requestId, rejectReason.trim());
      addToast('Request Rejected', 'Recipient has been notified.', 'info');
      setActiveRequestId(null);
      setRejectReason('');
      await loadData();
    } catch (err: any) {
      addToast('Reject Failed', err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="glass-panel rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileEdit size={16} className="text-brand-600" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Client Modification Requests & Versions
          </h3>
        </div>
        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
          Current Version: v{currentVersion}
        </span>
      </div>

      {loading && <p className="text-xs text-slate-500">Loading modification history...</p>}
      {error && <p className="text-xs text-rose-600">{error}</p>}

      {!loading && !error && requests.length === 0 && (
        <p className="text-xs text-slate-500">No modification requests submitted for this agreement.</p>
      )}

      {requests.length > 0 && (
        <div className="space-y-3">
          {requests.map((req) => (
            <div
              key={req.id}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {req.field_or_section}
                  </span>
                  <span className="text-slate-500 ml-2">
                    by {req.requester_name} ({req.requester_email}) · v{req.agreement_version_at_request}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  {req.status}
                  {req.applied_version ? ` (v${req.applied_version})` : ''}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                  <div className="font-semibold text-slate-500">Current Value</div>
                  <div>{req.current_value || '—'}</div>
                </div>
                <div className="p-2 rounded-lg bg-violet-50/60 dark:bg-violet-950/30">
                  <div className="font-semibold text-violet-700 dark:text-violet-300">Requested Value</div>
                  <div>{req.requested_value}</div>
                </div>
              </div>

              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                <strong>Reason:</strong> {req.reason}
              </div>

              {req.attachment_name && (
                <button
                  type="button"
                  onClick={() =>
                    void api.downloadOwnerModificationAttachment(agreementId, req.id, req.attachment_name)
                  }
                  className="inline-flex items-center gap-1.5 text-[11px] text-brand-600 hover:underline"
                >
                  <Paperclip size={11} />
                  <span>{req.attachment_name}</span>
                  <Download size={11} />
                </button>
              )}

              {req.owner_response && (
                <div className="p-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 text-[11px] text-emerald-900 dark:text-emerald-200">
                  <strong>Owner Response:</strong> {req.owner_response}
                  {req.reviewed_by_name ? ` · by ${req.reviewed_by_name}` : ''}
                </div>
              )}

              {canModify && (req.status === 'pending' || req.status === 'approved') && (
                <div className="pt-1">
                  {activeRequestId !== req.id ? (
                    <button
                      type="button"
                      onClick={() => setActiveRequestId(req.id)}
                      className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-medium"
                    >
                      Review & Respond
                    </button>
                  ) : (
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5 bg-slate-50/70 dark:bg-slate-900/70">
                      <div>
                        <label className="block font-semibold mb-1 text-[11px]">
                          Updated Agreement Content (for Approve & Apply New Version)
                        </label>
                        <textarea
                          rows={4}
                          value={editedContent}
                          onChange={(e) => setEditedContent(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg glass-input text-[11px]"
                        />
                      </div>
                      <input
                        type="text"
                        value={ownerResponse}
                        onChange={(e) => setOwnerResponse(e.target.value)}
                        placeholder="Optional response to recipient..."
                        className="w-full px-2.5 py-1.5 rounded-lg glass-input text-[11px]"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleApproveAndApply(req.id, true)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium inline-flex items-center gap-1"
                        >
                          <Check size={12} />
                          <span>Approve & Publish v{currentVersion + 1}</span>
                        </button>
                        {req.status === 'pending' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleApproveAndApply(req.id, false)}
                            className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11px] font-medium"
                          >
                            Approve Only
                          </button>
                        )}
                      </div>
                      {req.status === 'pending' && (
                        <div className="flex gap-2 pt-1 border-t border-slate-200 dark:border-slate-700">
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Rejection reason..."
                            className="flex-1 px-2.5 py-1.5 rounded-lg glass-input text-[11px]"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReject(req.id)}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-medium inline-flex items-center gap-1"
                          >
                            <X size={12} />
                            <span>Reject</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {versions.length > 0 && (
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <History size={14} />
            <span>Preserved Previous Versions ({versions.length})</span>
          </div>
          <div className="space-y-1.5">
            {versions.map((v) => (
              <div
                key={v.id}
                className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-1"
              >
                <div>
                  <span className="font-semibold">Version {v.version_number}</span>
                  {v.change_summary ? ` · ${v.change_summary}` : ''}
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  SHA-256: {String(v.document_hash || '').slice(0, 12)}... ·{' '}
                  {new Date(v.created_at).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
