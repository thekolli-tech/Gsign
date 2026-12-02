import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Upload, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../../services/api';

export const PublicOnboardingPortalView: React.FC = () => {
  const token = new URLSearchParams(window.location.search).get('onboarding_token') || '';
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadingTaskId, setUploadingTaskId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) {
      setError('Missing onboarding link token.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.getPublicOnboardingPortal(token);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Invalid or expired onboarding link.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleFileUpload = async (task: any, file: File) => {
    setUploadingTaskId(task.id);
    try {
      await api.uploadPublicOnboardingDocument(token, file, {
        category: task.required_category || 'Other supporting documents',
        title: `${task.required_category || 'Document'} — ${data?.employee?.full_name || 'Employee'}`,
        task_id: task.id,
      });
      await load();
    } catch (err: any) {
      setError(err.message || 'Document upload failed.');
    } finally {
      setUploadingTaskId(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-xs text-slate-500">
        Loading your onboarding portal…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
        <div className="max-w-md w-full glass-panel rounded-2xl p-6 text-center space-y-3">
          <AlertTriangle size={28} className="mx-auto text-rose-500" />
          <h1 className="text-base font-bold text-slate-900 dark:text-white">Onboarding Link Unavailable</h1>
          <p className="text-xs text-slate-500">{error || 'This onboarding link is invalid or expired.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="glass-panel rounded-2xl p-6 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-600 flex items-center gap-1">
              <ShieldCheck size={14} /> {data.company_name} · Employee Onboarding
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-brand-50 text-brand-700">
              {data.onboarding.status}
            </span>
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Welcome, {data.employee.full_name}
          </h1>
          <p className="text-xs text-slate-500">
            {data.employee.designation || 'Team Member'} · {data.employee.department} · Target Joining:{' '}
            {data.onboarding.joining_date ? String(data.onboarding.joining_date).slice(0, 10) : 'TBD'}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-6 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Onboarding Checklist &amp; Documents</h2>
          {(data.tasks || []).filter((t: any) => t.is_employee_task).map((task: any) => (
            <div key={task.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">{task.title}</div>
                <div className="text-[11px] text-slate-500">{task.description}</div>
              </div>
              <div className="flex items-center gap-2">
                {task.status === 'completed' || task.status === 'submitted' ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                    <CheckCircle2 size={14} /> {task.status}
                  </span>
                ) : task.task_type === 'document_upload' ? (
                  <label className="px-3 py-1.5 rounded-lg bg-brand-600 text-white font-semibold cursor-pointer inline-flex items-center gap-1.5">
                    <Upload size={13} />
                    {uploadingTaskId === task.id ? 'Uploading…' : 'Upload File'}
                    <input
                      type="file"
                      className="hidden"
                      disabled={uploadingTaskId === task.id}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleFileUpload(task, f);
                      }}
                    />
                  </label>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.completePublicOnboardingTask(token, task.id);
                      await load();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-brand-600 text-white font-semibold cursor-pointer"
                  >
                    Mark Done
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {(data.submitted_documents || []).length > 0 && (
          <div className="glass-panel rounded-2xl p-6 space-y-2 text-xs">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Submitted Documents</h2>
            {data.submitted_documents.map((doc: any) => (
              <div key={doc.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <span className="font-medium">{doc.title}</span>{' '}
                  <span className="text-slate-400">({doc.category})</span>
                </div>
                <span className="text-[11px] font-semibold capitalize text-slate-600">
                  {doc.verification_status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
