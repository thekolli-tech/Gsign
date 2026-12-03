import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Download, Lock, FileText, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api';

export const PublicSharedAgreementView: React.FC<{ token: string }> = ({ token }) => {
  const [data, setData] = useState<any | null>(null);
  const [passcode, setPasscode] = useState('');
  const [submittedPasscode, setSubmittedPasscode] = useState<string | undefined>(undefined);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (code?: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getPublicSharedAgreement(token, code);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Unable to load shared agreement.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load(submittedPasscode);
  }, [load, submittedPasscode]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-sm text-slate-500">
        Verifying secure share link…
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="glass-panel rounded-2xl p-6 max-w-md w-full text-center space-y-2">
          <h2 className="font-bold text-base text-rose-600">Access Unavailable</h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">{error}</p>
        </div>
      </div>
    );
  }

  if (data?.passcode_required) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmittedPasscode(passcode);
          }}
          className="glass-panel rounded-2xl p-6 max-w-sm w-full space-y-4 text-xs"
        >
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
            <Lock size={16} className="text-brand-600" /> Passcode Required
          </div>
          <p className="text-slate-500">Enter the access passcode to view {data.label || 'this completed agreement'}.</p>
          <input
            type="password"
            required
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="Enter passcode"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <button type="submit" className="glass-btn-primary w-full py-2 rounded-xl font-semibold cursor-pointer">
            Unlock Agreement
          </button>
        </form>
      </div>
    );
  }

  const ag = data?.agreement;
  return (
    <div className="min-h-screen py-10 px-4 max-w-4xl mx-auto space-y-6 text-xs">
      <div className="glass-panel rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
            <ShieldCheck size={13} /> Verified Completed Agreement
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">{ag?.title}</h1>
          <p className="text-slate-500">
            {ag?.company_name} · {ag?.agreement_number} · Status: {ag?.status}
          </p>
        </div>
        {data?.allow_download && (
          <a
            href={api.getPublicSharedAgreementDownloadUrl(token, submittedPasscode)}
            className="glass-btn-primary px-4 py-2 rounded-xl font-semibold inline-flex items-center gap-2"
          >
            <Download size={14} /> Download Completed PDF
          </a>
        )}
      </div>

      <div className="glass-panel rounded-2xl p-6 space-y-3">
        <div className="font-bold text-sm flex items-center gap-1.5">
          <FileText size={15} className="text-brand-600" /> Agreement Content
        </div>
        <pre className="whitespace-pre-wrap font-sans text-slate-700 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
          {ag?.content || ''}
        </pre>
      </div>

      {(data?.signatures || []).length > 0 && (
        <div className="glass-panel rounded-2xl p-6 space-y-3">
          <div className="font-bold text-sm flex items-center gap-1.5">
            <CheckCircle2 size={15} className="text-emerald-600" /> Signature Certificates &amp; Evidence
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.signatures.map((s: any, idx: number) => (
              <div key={idx} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="font-semibold">{s.signer_name}</div>
                <div className="text-slate-500">{s.signer_email} · {s.signature_type}</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Signed: {s.signed_at ? new Date(s.signed_at).toLocaleString() : '—'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
