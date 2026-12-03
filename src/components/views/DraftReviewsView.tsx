import React, { useCallback, useEffect, useState } from 'react';
import {
  FileCheck2,
  Plus,
  Upload,
  Send,
  CheckCircle2,
  MessageSquare,
  RefreshCw,
  Copy,
  FileText,
  ScanLine,
  ArrowRight,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

const STATUS_BADGE: Record<string, string> = {
  Draft: 'bg-slate-100 text-slate-700',
  'Under Review': 'bg-amber-50 text-amber-700',
  'Changes Requested': 'bg-rose-50 text-rose-700',
  Approved: 'bg-emerald-50 text-emerald-700',
  Finalised: 'bg-brand-100 text-brand-800',
};

export const DraftReviewsView: React.FC = () => {
  const { agreements, addToast, setActiveView, setSelectedAgreementId } = useApp();
  const [reviews, setReviews] = useState<any[]>([]);
  const [selectedReview, setSelectedReview] = useState<any | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [newTitle, setNewTitle] = useState('');
  const [newAgreementId, setNewAgreementId] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);

  const [reviewerName, setReviewerName] = useState('');
  const [reviewerEmail, setReviewerEmail] = useState('');
  const [sendMessage, setSendMessage] = useState('');
  const [commentText, setCommentText] = useState('');

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.listDraftReviews(statusFilter);
      setReviews(Array.isArray(rows) ? rows : []);
    } catch (err: any) {
      addToast('Error', err.message || 'Failed to load draft reviews.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, addToast]);

  const loadDetail = async (id: string) => {
    try {
      const detail = await api.getDraftReview(id);
      setSelectedReview(detail);
    } catch (err: any) {
      addToast('Error', err.message, 'error');
    }
  };

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      const created = await api.createDraftReview({
        title: newTitle.trim(),
        agreement_id: newAgreementId || undefined,
        description: newDesc.trim() || undefined,
        draft_source: newAgreementId ? 'prepared' : 'uploaded_pdf',
      });
      addToast('Draft Review Created', 'Upload or generate a draft PDF and optional scanned copy.', 'success');
      setNewTitle('');
      setNewDesc('');
      await loadList();
      await loadDetail(created.id);
    } catch (err: any) {
      addToast('Error', err.message, 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleFileUpload = async (kind: 'draft' | 'scanned', file: File | null) => {
    if (!file || !selectedReview) return;
    try {
      await api.uploadDraftReviewFile(selectedReview.id, kind, file);
      addToast('Uploaded', `${kind === 'draft' ? 'Draft PDF' : 'Scanned copy'} attached.`, 'success');
      await loadDetail(selectedReview.id);
      await loadList();
    } catch (err: any) {
      addToast('Upload Failed', err.message, 'error');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReview || !reviewerName.trim() || !reviewerEmail.trim()) return;
    try {
      await api.sendDraftForReview(selectedReview.id, {
        reviewers: [{ name: reviewerName.trim(), email: reviewerEmail.trim() }],
        message: sendMessage.trim() || undefined,
      });
      addToast('Sent for Review', `Invitation emailed to ${reviewerEmail.trim()}.`, 'success');
      setReviewerName('');
      setReviewerEmail('');
      setSendMessage('');
      await loadDetail(selectedReview.id);
      await loadList();
    } catch (err: any) {
      addToast('Send Failed', err.message, 'error');
    }
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileCheck2 size={20} className="text-brand-600" /> Draft PDF &amp; Scanned Agreement Review
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Prepare or upload draft PDFs, attach scanned copies, collect reviewer feedback, and approve before electronic signing.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'Draft', 'Under Review', 'Changes Requested', 'Approved', 'Finalised'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer ${
                statusFilter === st
                  ? 'bg-brand-600 text-white'
                  : 'glass-panel text-slate-600 dark:text-slate-300'
              }`}
            >
              {st === 'all' ? 'All' : st}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleCreate} className="glass-panel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-500">Review Title *</span>
          <input
            required
            placeholder="e.g. Vendor MSA Draft v1"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-500">Link Agreement (Optional)</span>
          <select
            value={newAgreementId}
            onChange={(e) => setNewAgreementId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <option value="">Standalone Draft / Upload</option>
            {agreements.map((a) => (
              <option key={a.id} value={(a as any).uuid || a.id}>{a.templateType || a.id} ({a.status})</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-[11px] font-medium text-slate-500">Notes (Optional)</span>
          <input
            placeholder="Review scope or instructions"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
        </label>
        <button
          type="submit"
          disabled={creating}
          className="glass-btn-primary px-4 py-2 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus size={14} /> Create Draft Review
        </button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 glass-panel rounded-2xl overflow-hidden h-fit">
          {loading ? (
            <div className="p-6 text-center text-slate-500">Loading draft reviews…</div>
          ) : reviews.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No draft reviews yet. Create one above to begin.</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {reviews.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => loadDetail(r.id)}
                  className={`w-full p-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-900/50 transition cursor-pointer ${
                    selectedReview?.id === r.id ? 'bg-brand-50/50 dark:bg-brand-950/20' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">{r.title}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${STATUS_BADGE[r.status] || STATUS_BADGE.Draft}`}>
                      {r.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Rev {r.revision_number} · {r.draft_file_name || 'No draft PDF'} {r.scanned_file_name ? `· Scanned: ${r.scanned_file_name}` : ''}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7">
          {!selectedReview ? (
            <div className="glass-panel rounded-2xl p-10 text-center text-slate-500">
              Select a draft review from the left to attach files, invite reviewers, or approve.
            </div>
          ) : (
            <div className="glass-panel rounded-2xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {selectedReview.title} <span className="text-xs font-normal text-slate-500">(Revision {selectedReview.revision_number})</span>
                  </h2>
                  <p className="text-slate-500">{selectedReview.description || 'Pre-signing draft review workflow'}</p>
                </div>
                <span className={`px-3 py-1 rounded-full font-bold ${STATUS_BADGE[selectedReview.status] || STATUS_BADGE.Draft}`}>
                  {selectedReview.status}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-semibold flex items-center gap-1.5">
                    <FileText size={14} className="text-brand-600" /> Draft PDF
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {selectedReview.draft_file_name || 'No draft PDF attached yet'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1">
                      <Upload size={12} /> Upload PDF
                      <input type="file" accept=".pdf,application/pdf" className="hidden" onChange={(e) => handleFileUpload('draft', e.target.files?.[0] || null)} />
                    </label>
                    {selectedReview.agreement_id && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.generateDraftReviewPdf(selectedReview.id);
                          addToast('Generated', 'Draft PDF generated from linked agreement.', 'success');
                          await loadDetail(selectedReview.id);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-brand-200 text-brand-700 hover:bg-brand-50 cursor-pointer"
                      >
                        Generate from Agreement
                      </button>
                    )}
                    {selectedReview.draft_storage_key && (
                      <a href={api.getDraftReviewFileUrl(selectedReview.id, 'draft')} target="_blank" rel="noreferrer" className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold">
                        View Draft
                      </a>
                    )}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-semibold flex items-center gap-1.5">
                    <ScanLine size={14} className="text-brand-600" /> Scanned Agreement Copy
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {selectedReview.scanned_file_name || 'Optional scanned copy not attached'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1">
                      <Upload size={12} /> Upload Scan
                      <input type="file" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={(e) => handleFileUpload('scanned', e.target.files?.[0] || null)} />
                    </label>
                    {selectedReview.scanned_storage_key && (
                      <a href={api.getDraftReviewFileUrl(selectedReview.id, 'scanned')} target="_blank" rel="noreferrer" className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold">
                        View Scan
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {selectedReview.status !== 'Finalised' && (
                <form onSubmit={handleSend} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Send size={13} className="text-brand-600" /> Send to Reviewer (Email &amp; Secure Link)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input required placeholder="Reviewer Name" value={reviewerName} onChange={(e) => setReviewerName(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                    <input required type="email" placeholder="Reviewer Email" value={reviewerEmail} onChange={(e) => setReviewerEmail(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                    <input placeholder="Note (optional)" value={sendMessage} onChange={(e) => setSendMessage(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  </div>
                  <button type="submit" className="glass-btn-primary px-4 py-1.5 rounded-lg font-semibold cursor-pointer">
                    Send Review Request
                  </button>
                </form>
              )}

              {Array.isArray(selectedReview.reviewers_json) && selectedReview.reviewers_json.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-semibold">Reviewers</div>
                  {selectedReview.reviewers_json.map((rev: any, idx: number) => (
                    <div key={idx} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                      <div>
                        <span className="font-semibold">{rev.name}</span> ({rev.email}) · <span className="capitalize">{rev.status}</span>
                      </div>
                      {rev.review_url && (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(rev.review_url);
                            addToast('Copied', 'Reviewer link copied.', 'success');
                          }}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy size={11} /> Copy Link
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <div className="font-semibold flex items-center gap-1.5">
                  <MessageSquare size={13} className="text-brand-600" /> Review Comments &amp; History
                </div>
                <div className="max-h-48 overflow-y-auto space-y-2">
                  {(selectedReview.comments || []).map((c: any) => (
                    <div key={c.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <span><strong>{c.author_name}</strong> · Rev {c.revision_number} · {c.action_type}</span>
                        <span>{new Date(c.created_at).toLocaleString()}</span>
                      </div>
                      <div className="mt-1">{c.comment}</div>
                    </div>
                  ))}
                </div>
                {selectedReview.status !== 'Finalised' && (
                  <div className="flex gap-2 pt-1">
                    <input
                      placeholder="Add internal review comment…"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!commentText.trim()) return;
                        await api.addDraftReviewFeedback(selectedReview.id, { action: 'comment', comment: commentText });
                        setCommentText('');
                        await loadDetail(selectedReview.id);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      Comment
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap gap-2">
                  {selectedReview.status !== 'Finalised' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.reviseDraftReview(selectedReview.id);
                        addToast('New Revision', 'Draft moved to next revision for updates.', 'info');
                        await loadDetail(selectedReview.id);
                        await loadList();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw size={12} /> New Revision
                    </button>
                  )}
                  {selectedReview.status !== 'Approved' && selectedReview.status !== 'Finalised' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.approveDraftReview(selectedReview.id);
                        addToast('Draft Approved', 'Draft approved. Finalise when ready for electronic signing.', 'success');
                        await loadDetail(selectedReview.id);
                        await loadList();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 size={12} /> Approve Draft
                    </button>
                  )}
                  {selectedReview.status === 'Approved' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.finaliseDraftReview(selectedReview.id);
                        addToast('Finalised', 'Draft finalised and ready for the signing workflow.', 'success');
                        await loadDetail(selectedReview.id);
                        await loadList();
                      }}
                      className="glass-btn-primary px-4 py-1.5 rounded-lg font-semibold cursor-pointer"
                    >
                      Finalise Draft
                    </button>
                  )}
                </div>

                {selectedReview.status === 'Finalised' && selectedReview.agreement_id && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAgreementId(selectedReview.agreement_id);
                      setActiveView('agreement_detail');
                    }}
                    className="glass-btn-primary px-4 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    Proceed to Signing <ArrowRight size={13} />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
