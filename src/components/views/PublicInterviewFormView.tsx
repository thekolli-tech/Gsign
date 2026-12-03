import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileUp,
  Loader2,
  ShieldCheck,
  AlertCircle,
  Building2,
  Sparkles,
  FileText,
} from 'lucide-react';
import { api } from '../../services/api';

interface FormField {
  id: string;
  key: string;
  type: string;
  label: string;
  placeholder?: string;
  help_text?: string;
  required: boolean;
  options?: string[];
  order: number;
}

interface PublicFormSchema {
  title: string;
  description: string;
  company_name: string;
  logo_data_url?: string | null;
  privacy_policy_url?: string | null;
  fields: FormField[];
}

export const PublicInterviewFormView: React.FC = () => {
  const token = useMemo(() => {
    try {
      const match = window.location.pathname.match(/\/apply\/([^/?#]+)/i);
      return match?.[1] ? decodeURIComponent(match[1]) : '';
    } catch {
      return '';
    }
  }, []);

  const [form, setForm] = useState<PublicFormSchema | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `sub-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<{
    submission_reference: string;
    submitted_at: string;
  } | null>(null);

  useEffect(() => {
    if (!token) {
      setLoadError('Invalid application link.');
      setLoading(false);
      return;
    }
    let active = true;
    api
      .getPublicInterviewForm(token)
      .then((res) => {
        if (!active) return;
        setForm(res);
      })
      .catch((err: any) => {
        if (!active) return;
        setLoadError(err?.message || 'This interview form is unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const sortedFields = useMemo(() => {
    if (!form?.fields) return [];
    return [...form.fields].sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [form]);

  const completionPct = useMemo(() => {
    const reqFields = sortedFields.filter((f) => f.required);
    if (reqFields.length === 0) return privacyConsent ? 100 : 50;
    let filled = 0;
    for (const f of reqFields) {
      if (f.type === 'resume_upload') {
        if (resumeFile) filled += 1;
      } else {
        const v = answers[f.id];
        if (Array.isArray(v) ? v.length > 0 : String(v ?? '').trim().length > 0) {
          filled += 1;
        }
      }
    }
    return Math.round((filled / reqFields.length) * 100);
  }, [sortedFields, answers, resumeFile, privacyConsent]);

  const handleResumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSubmitError(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      setResumeFile(null);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setSubmitError('Resume file exceeds the 10 MB maximum size.');
      e.target.value = '';
      return;
    }
    const ext = file.name.toLowerCase().split('.').pop() || '';
    if (!['pdf', 'doc', 'docx'].includes(ext)) {
      setSubmitError('Only PDF, DOC, and DOCX resume files are accepted.');
      e.target.value = '';
      return;
    }
    setResumeFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !form) return;
    setSubmitError(null);

    if (!privacyConsent) {
      setSubmitError('Please accept the privacy consent before submitting.');
      return;
    }

    for (const field of sortedFields) {
      if (!field.required) continue;
      if (field.type === 'resume_upload') {
        if (!resumeFile) {
          setSubmitError(`Please upload your ${field.label}.`);
          return;
        }
      } else {
        const val = answers[field.id];
        const empty = Array.isArray(val) ? val.length === 0 : !String(val ?? '').trim();
        if (empty) {
          setSubmitError(`"${field.label}" is required.`);
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('answers_json', JSON.stringify(answers));
      fd.append('privacy_consent_accepted', 'true');
      fd.append('idempotency_key', idempotencyKey);
      fd.append('_hp_website', honeypot);
      if (resumeFile) {
        fd.append('resume', resumeFile);
      }

      const res = await api.submitPublicInterviewForm(token, fd);
      setSubmittedRef({
        submission_reference: res.submission_reference,
        submitted_at: res.submitted_at,
      });
    } catch (err: any) {
      setSubmitError(err?.message || 'Unable to submit your application. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="glass-panel-elevated rounded-2xl px-6 py-4 flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 size={18} className="animate-spin text-violet-600" />
          <span>Loading interview application form...</span>
        </div>
      </div>
    );
  }

  if (loadError || !form) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="glass-panel-elevated rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle size={24} />
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Form Unavailable
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {loadError || 'This application form is no longer active.'}
          </p>
        </div>
      </div>
    );
  }

  if (submittedRef) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="glass-panel-elevated rounded-3xl p-8 max-w-lg w-full text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 size={28} />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Application Submitted
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Thank you for applying to {form.company_name}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your response for <strong>{form.title}</strong> has been securely recorded.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-1">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Submission Reference Number
            </div>
            <div className="text-lg font-mono font-bold text-slate-900 dark:text-white">
              {submittedRef.submission_reference}
            </div>
            <div className="text-[11px] text-slate-400">
              Submitted on {new Date(submittedRef.submitted_at).toLocaleString()}
            </div>
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1.5">
            <ShieldCheck size={14} className="text-violet-600" />
            <span>Powered by GSIGN Secure Submissions</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-6 sm:py-10 px-3 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Company Header Card */}
        <div className="glass-panel-elevated rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {form.logo_data_url ? (
                <img
                  src={form.logo_data_url}
                  alt={form.company_name}
                  className="h-11 w-11 rounded-xl object-contain bg-white p-1 border border-slate-200/70"
                />
              ) : (
                <div className="h-11 w-11 rounded-xl bg-violet-50 dark:bg-violet-950/50 border border-violet-200/70 dark:border-violet-800 flex items-center justify-center text-violet-600">
                  <Building2 size={20} />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-violet-700 dark:text-violet-300 truncate">
                  {form.company_name}
                </div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  {form.title}
                </h1>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300 border border-violet-200/80 dark:border-violet-800 shrink-0">
              {completionPct}% Complete
            </span>
          </div>

          {form.description && (
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {form.description}
            </p>
          )}

          <div className="w-full h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-violet-500 to-violet-500 rounded-full transition-all duration-300"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>

        {/* Candidate Application Form */}
        <form onSubmit={handleSubmit} className="glass-panel-elevated rounded-3xl p-6 sm:p-8 space-y-5">
          {/* Anti-spam honeypot field (hidden from real users) */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="hp_website">Website</label>
            <input
              id="hp_website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>

          {submitError && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2"
            >
              <AlertCircle size={15} className="shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="space-y-4">
            {sortedFields.map((field) => {
              const val = answers[field.id] ?? '';
              const setVal = (next: any) =>
                setAnswers((prev) => ({ ...prev, [field.id]: next }));

              if (field.type === 'resume_upload') {
                return (
                  <div key={field.id} className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      {field.label} {field.required && <span className="text-rose-500">*</span>}
                    </label>
                    <label className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl border border-dashed border-violet-300 dark:border-violet-700 bg-violet-50/40 dark:bg-violet-950/20 cursor-pointer hover:bg-violet-50/80 transition-colors">
                      <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                        {resumeFile ? (
                          <FileText size={18} className="text-emerald-600 shrink-0" />
                        ) : (
                          <FileUp size={18} className="text-violet-600 shrink-0" />
                        )}
                        <div>
                          <div className="font-medium text-slate-800 dark:text-white">
                            {resumeFile ? resumeFile.name : 'Click to upload Resume / CV'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {resumeFile
                              ? `${Math.max(1, Math.round(resumeFile.size / 1024))} KB`
                              : 'PDF, DOC, or DOCX (max 10 MB)'}
                          </div>
                        </div>
                      </div>
                      <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200">
                        {resumeFile ? 'Change File' : 'Browse'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        className="hidden"
                        onChange={handleResumeChange}
                      />
                    </label>
                  </div>
                );
              }

              if (field.type === 'long_text') {
                return (
                  <div key={field.id} className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      {field.label} {field.required && <span className="text-rose-500">*</span>}
                    </label>
                    <textarea
                      rows={4}
                      required={field.required}
                      placeholder={field.placeholder || 'Write your response...'}
                      value={val}
                      onChange={(e) => setVal(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-none focus:border-violet-500"
                    />
                  </div>
                );
              }

              if (field.type === 'single_choice' || field.type === 'gender' || field.type === 'employment_status') {
                const opts =
                  field.options && field.options.length > 0
                    ? field.options
                    : field.type === 'gender'
                    ? ['Prefer not to say', 'Female', 'Male', 'Non-binary']
                    : ['Employed', 'Unemployed', 'Student / Fresh Graduate', 'Freelancer'];
                return (
                  <div key={field.id} className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      {field.label} {field.required && <span className="text-rose-500">*</span>}
                    </label>
                    <select
                      required={field.required}
                      value={val}
                      onChange={(e) => setVal(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-none focus:border-violet-500"
                    >
                      <option value="">Select an option</option>
                      {opts.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              }

              if (field.type === 'multiple_choice') {
                const selected: string[] = Array.isArray(val) ? val : [];
                const opts = field.options && field.options.length > 0 ? field.options : ['Option 1', 'Option 2'];
                return (
                  <div key={field.id} className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      {field.label} {field.required && <span className="text-rose-500">*</span>}
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {opts.map((opt) => {
                        const checked = selected.includes(opt);
                        return (
                          <label
                            key={opt}
                            className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer ${
                              checked
                                ? 'bg-violet-50 dark:bg-violet-950/40 border-violet-300 dark:border-violet-700 text-violet-900 dark:text-violet-200'
                                : 'bg-white/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) setVal([...selected, opt]);
                                else setVal(selected.filter((s) => s !== opt));
                              }}
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              if (field.type === 'yes_no') {
                return (
                  <div key={field.id} className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                      {field.label} {field.required && <span className="text-rose-500">*</span>}
                    </label>
                    <div className="flex gap-2.5">
                      {['Yes', 'No'].map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          onClick={() => setVal(choice)}
                          className={`px-4 py-2 rounded-xl border text-xs font-medium transition-colors ${
                            val === choice
                              ? 'bg-violet-600 text-white border-violet-600'
                              : 'bg-white/80 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {choice}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              }

              const inputType =
                field.type === 'email'
                  ? 'email'
                  : field.type === 'mobile_number'
                  ? 'tel'
                  : field.type === 'date' || field.type === 'date_of_birth'
                  ? 'date'
                  : field.type === 'years_of_experience'
                  ? 'number'
                  : 'text';

              return (
                <div key={field.id} className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                    {field.label} {field.required && <span className="text-rose-500">*</span>}
                  </label>
                  <input
                    type={inputType}
                    required={field.required}
                    placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}`}
                    value={val}
                    onChange={(e) => setVal(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-none focus:border-violet-500"
                  />
                  {field.help_text && (
                    <p className="text-[11px] text-slate-500">{field.help_text}</p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800">
            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={privacyConsent}
                onChange={(e) => setPrivacyConsent(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I consent to {form.company_name} collecting and processing my application details and uploaded resume for recruitment evaluation.{' '}
                {form.privacy_policy_url && (
                  <a
                    href={form.privacy_policy_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-violet-600 dark:text-violet-400 underline"
                  >
                    Privacy Policy
                  </a>
                )}
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-violet-600 to-violet-600 hover:from-violet-700 hover:to-violet-700 text-white text-sm font-semibold shadow-sm flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Submitting Application...</span>
              </>
            ) : (
              <>
                <Sparkles size={16} />
                <span>Submit Application</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
