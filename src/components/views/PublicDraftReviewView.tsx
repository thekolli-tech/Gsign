import React, { useCallback, useEffect, useState } from 'react';
import { FileText, ScanLine, MessageSquare, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../../services/api';

export const PublicDraftReviewView: React.FC<{ token: string }> = ({ token }) => {
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getPublicDraftReview(token);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Unable to load draft review.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (action: 'comment' | 'changes_requested' | 'approved') => {
    if (!comment.trim()) return;
    setSubmitting(true);
    try {
      await api.submitPublicDraftReviewFeedback(token, { action, comment: comment.trim() });
      setDoneMsg(`Submitted "${action.replace('_', ' ')}" successfully.`);
      setComment('');
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center p-6 text-sm text-slate-500">Loading draft review…</div>;
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="glass-panel rounded-2xl p-6 max-w-md w-full text-center space-y-2">
          <h2 className="font-bold text-rose-600">Review Link Unavailable</h2>
          <p className="text-xs text-slate-500">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-10 px-4 max-w-4xl mx-auto space-y-6 text-xs">
      <div className="glass-panel rounded-2xl p-6 space-y-2">
        <div className="text-[11px] font-semibold text-brand-600 uppercase tracking-wider">
          {data?.company_name} · Draft Review (Revision {data?.revision_number})
        </div>
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">{data?.title}</h1>
        <p className="text-slate-500">{data?.description}</p>
        <div className="flex flex-wrap gap-3 pt-2">
          {data?.has_draft_pdf && (
            <a
              href={api.getPublicDraftReviewFileUrl(token, 'draft')}
              target="_blank"
              rel="noreferrer"
              className="glass-btn-primary px-4 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5"
            >
              <FileText size={14} /> Open Draft PDF ({data.draft_file_name})
            </a>
          )}
          {data?.has_scanned_copy && (
            <a
              href={api.getPublicDraftReviewFileUrl(token, 'scanned')}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1.5"
            >
              <ScanLine size={14} /> Open Scanned Copy ({data.scanned_file_name})
            </a>
          )}
        </div>
      </div>

      {doneMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
          {doneMsg}
        </div>
      )}

      <div className="glass-panel rounded-2xl p-6 space-y-3">
        <div className="font-bold text-sm flex items-center gap-1.5">
          <MessageSquare size={15} className="text-brand-600" /> Reviewer Feedback
        </div>
        <textarea
          rows={3}
          placeholder="Enter your comments, requested corrections, or approval note…"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={submitting} onClick={() => submit('comment')} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">
            Post Comment
          </button>
          <button type="button" disabled={submitting} onClick={() => submit('changes_requested')} className="px-4 py-2 rounded-xl bg-amber-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer">
            <AlertCircle size={13} /> Request Changes
          </button>
          <button type="button" disabled={submitting} onClick={() => submit('approved')} className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer">
            <CheckCircle2 size={13} /> Approve Draft
          </button>
        </div>
      </div>

      {(data?.comments || []).length > 0 && (
        <div className="glass-panel rounded-2xl p-6 space-y-2">
          <div className="font-bold text-sm">Review History</div>
          {data.comments.map((c: any) => (
            <div key={c.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60">
              <div className="text-[11px] text-slate-500">
                <strong>{c.author_name}</strong> · Rev {c.revision_number} · {c.action_type} · {new Date(c.created_at).toLocaleString()}
              </div>
              <div className="mt-1">{c.comment}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
