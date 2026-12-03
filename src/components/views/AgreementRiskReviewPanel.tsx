import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldAlert,
  FileSearch,
  Upload,
  AlertTriangle,
  Calendar,
  Scale,
  Loader2,
  FileText,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

const SEVERITY_STYLES: Record<string, string> = {
  Critical: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200',
  High: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-200',
  Medium: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200',
  Low: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200',
  Informational: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200',
};

export const AgreementRiskReviewPanel: React.FC<{ initialAgreementId?: string }> = ({
  initialAgreementId,
}) => {
  const { agreements, addToast } = useApp();
  const [selectedAgreementId, setSelectedAgreementId] = useState(initialAgreementId || '');
  const [file, setFile] = useState<File | null>(null);
  const [jurisdiction, setJurisdiction] = useState('India');
  const [documentContext, setDocumentContext] = useState('');
  const [running, setRunning] = useState(false);
  const [activeReview, setActiveReview] = useState<any | null>(null);
  const [history, setHistory] = useState<any[]>([]);

  const loadHistory = useCallback(async () => {
    try {
      const rows = await api.listAiAgreementReviews(selectedAgreementId || undefined);
      setHistory(Array.isArray(rows) ? rows : []);
    } catch {
      // ignore
    }
  }, [selectedAgreementId]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleRunReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgreementId && !file) {
      addToast('Select Source', 'Choose an existing agreement or upload a file to review.', 'warning');
      return;
    }
    setRunning(true);
    try {
      const result = file
        ? await api.uploadAndReviewAgreement(file, {
            sourceTitle: file.name,
            jurisdiction,
            documentContext,
          })
        : await api.runAiAgreementReview({
            agreementId: selectedAgreementId,
            jurisdiction,
            documentContext,
          });
      setActiveReview(result);
      addToast('Review Complete', 'AI agreement understanding & risk review generated.', 'success');
      await loadHistory();
    } catch (err: any) {
      addToast('Review Failed', err.message || 'Could not analyze agreement.', 'error');
    } finally {
      setRunning(false);
    }
  };

  const selectedAgreement = agreements.find(
    (a) => ((a as any).uuid || a.id) === (activeReview?.agreement_id || selectedAgreementId),
  );

  return (
    <div className="space-y-5 text-xs">
      <form onSubmit={handleRunReview} className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <FileSearch size={16} className="text-brand-600" /> AI Agreement Understanding &amp; Risk Review
          </div>
          <span className="text-[11px] text-slate-500">
            Read-only analysis · Original agreement is never modified
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-500">Existing Agreement</span>
            <select
              value={selectedAgreementId}
              onChange={(e) => {
                setSelectedAgreementId(e.target.value);
                if (e.target.value) setFile(null);
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <option value="">Select agreement (or upload file)…</option>
              {agreements.map((ag) => (
                <option key={ag.id} value={(ag as any).uuid || ag.id}>
                  {ag.templateType || ag.id} ({ag.status})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-500">Or Upload Agreement (PDF / TXT)</span>
            <input
              type="file"
              accept=".pdf,.txt,application/pdf,text/plain"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setFile(f);
                if (f) setSelectedAgreementId('');
              }}
              className="w-full px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-500">Jurisdiction</span>
            <input
              placeholder="e.g. India, Karnataka"
              value={jurisdiction}
              onChange={(e) => setJurisdiction(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-500">Context (Optional)</span>
            <input
              placeholder="e.g. Vendor MSA, Employment Offer"
              value={documentContext}
              onChange={(e) => setDocumentContext(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={running}
            className="glass-btn-primary px-5 py-2 rounded-xl font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {running ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            {running ? 'Analyzing Agreement…' : 'Run AI Risk Review'}
          </button>
        </div>
      </form>

      {activeReview && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className={`${selectedAgreement ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-4`}>
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    {activeReview.source_title}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Provider: {activeReview.provider} ({activeReview.model})
                  </p>
                </div>
                <span className={`px-3 py-1 rounded-full font-bold border ${SEVERITY_STYLES[activeReview.overall_risk_level] || SEVERITY_STYLES.Medium}`}>
                  Overall Risk: {activeReview.overall_risk_level}
                </span>
              </div>
              <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{activeReview.summary}</p>
              <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{activeReview.disclaimer}</span>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldAlert size={15} className="text-brand-600" /> Findings ({(activeReview.findings_json || []).length})
              </h4>
              <div className="space-y-3">
                {(activeReview.findings_json || []).map((f: any, idx: number) => (
                  <div key={idx} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{f.category}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-500">{f.clause_or_page}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${SEVERITY_STYLES[f.severity] || SEVERITY_STYLES.Informational}`}>
                          {f.severity}
                        </span>
                      </div>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">{f.explanation}</p>
                    <p className="text-[11px] text-slate-500"><strong>Why it matters:</strong> {f.why_attention}</p>
                    <p className="text-[11px] text-brand-700 dark:text-brand-300"><strong>Suggested action:</strong> {f.suggested_action}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="glass-panel rounded-2xl p-4 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Scale size={14} className="text-brand-600" /> Party Obligations
                </h4>
                {(activeReview.obligations_json || []).map((o: any, i: number) => (
                  <div key={i} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                    <div className="font-semibold">{o.party}</div>
                    <div className="text-slate-600 dark:text-slate-300">{o.obligation}</div>
                  </div>
                ))}
              </div>
              <div className="glass-panel rounded-2xl p-4 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Calendar size={14} className="text-brand-600" /> Key Dates &amp; Renewals
                </h4>
                {(activeReview.key_dates_json || []).length === 0 ? (
                  <div className="text-slate-500">No explicit dates or renewal deadlines extracted.</div>
                ) : (
                  (activeReview.key_dates_json || []).map((d: any, i: number) => (
                    <div key={i} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                      <div className="font-semibold">{d.label}</div>
                      <div className="text-slate-600 dark:text-slate-300">{d.date_or_rule}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {selectedAgreement && (
            <div className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-3 h-fit max-h-[750px] overflow-y-auto">
              <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <FileText size={15} className="text-brand-600" /> Original Agreement Preview
              </div>
              <div className="text-[11px] text-slate-500">{selectedAgreement.templateType || selectedAgreement.id}</div>
              <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                {selectedAgreement.content || 'No text content stored on this agreement.'}
              </pre>
            </div>
          )}
        </div>
      )}

      {history.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 space-y-2">
          <div className="font-semibold text-slate-800 dark:text-slate-200">Recent AI Reviews</div>
          <div className="flex flex-wrap gap-2">
            {history.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveReview(item)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
              >
                <div className="font-semibold">{item.source_title}</div>
                <div className="text-[10px] text-slate-500">
                  {item.overall_risk_level} · {new Date(item.created_at).toLocaleDateString()}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
