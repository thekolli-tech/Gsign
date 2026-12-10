import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  QrCode,
  Plus,
  Copy,
  Download,
  RefreshCw,
  Trash2,
  Eye,
  Edit3,
  CheckCircle2,
  Search,
  FileSpreadsheet,
  ArrowUp,
  ArrowDown,
  Printer,
  FileText,
  X,
  ExternalLink,
  AlertCircle,
  ChevronDown,
  Filter,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { InterviewAppointmentsPanel } from './InterviewAppointmentsPanel';

const FIELD_TYPE_OPTIONS = [
  { value: 'full_name', label: 'Full Name' },
  { value: 'email', label: 'Email Address' },
  { value: 'mobile_number', label: 'Mobile Number' },
  { value: 'date_of_birth', label: 'Date of Birth' },
  { value: 'gender', label: 'Gender' },
  { value: 'current_location', label: 'Current Location' },
  { value: 'educational_qualification', label: 'Educational Qualification' },
  { value: 'college_university', label: 'College / University' },
  { value: 'years_of_experience', label: 'Years of Experience' },
  { value: 'employment_status', label: 'Current Employment Status' },
  { value: 'skills', label: 'Skills' },
  { value: 'position_applied', label: 'Position Applied For' },
  { value: 'expected_salary', label: 'Expected Salary' },
  { value: 'notice_period', label: 'Notice Period' },
  { value: 'resume_upload', label: 'Resume / CV Upload' },
  { value: 'short_text', label: 'Short-Answer Text' },
  { value: 'long_text', label: 'Long-Answer Text' },
  { value: 'single_choice', label: 'Single-Choice Selection' },
  { value: 'multiple_choice', label: 'Multiple-Choice Selection' },
  { value: 'date', label: 'Date Selection' },
  { value: 'yes_no', label: 'Yes / No' },
  { value: 'custom', label: 'Custom Field' },
] as const;

const SUBMISSION_STATUSES = [
  'New',
  'Reviewing',
  'Shortlisted',
  'Interview Scheduled',
  'Selected',
  'Rejected',
  'Archived',
] as const;

interface BuilderField {
  id: string;
  key: string;
  type: string;
  label: string;
  placeholder?: string;
  required: boolean;
  options?: string[];
  order: number;
}

const DEFAULT_FIELDS: BuilderField[] = [
  { id: 'f-name', key: 'full_name', type: 'full_name', label: 'Full Name', required: true, order: 1 },
  { id: 'f-email', key: 'email', type: 'email', label: 'Email Address', required: true, order: 2 },
  { id: 'f-phone', key: 'mobile_number', type: 'mobile_number', label: 'Mobile Number', required: true, order: 3 },
  { id: 'f-pos', key: 'position_applied', type: 'position_applied', label: 'Position Applied For', required: true, order: 4 },
  { id: 'f-exp', key: 'years_of_experience', type: 'years_of_experience', label: 'Years of Experience', required: false, order: 5 },
  { id: 'f-resume', key: 'resume_upload', type: 'resume_upload', label: 'Resume / CV', required: true, order: 6 },
];

export const InterviewFormsView: React.FC = () => {
  const { addToast, currentUser, branding } = useApp();
  const [tab, setTab] = useState<'forms' | 'submissions' | 'appointments'>('forms');
  const [scheduleSubmissionId, setScheduleSubmissionId] = useState<string | null>(null);

  const [forms, setForms] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Builder modal state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editingFormId, setEditingFormId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [companyName, setCompanyName] = useState(branding.emailDisplayName || branding.logoText || '');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(branding.logoUrl || null);
  const [privacyUrl, setPrivacyUrl] = useState('https://www.gsign.in/privacy');
  const [notifEnabled, setNotifEnabled] = useState(true);
  const [notifEmailsRaw, setNotifEmailsRaw] = useState(currentUser?.email || '');
  const [candidateConfirm, setCandidateConfirm] = useState(true);
  const [retentionDays, setRetentionDays] = useState(365);
  const [fields, setFields] = useState<BuilderField[]>(DEFAULT_FIELDS);
  const [savingForm, setSavingForm] = useState(false);

  // QR modal state
  const [qrForm, setQrForm] = useState<any | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrSvg, setQrSvg] = useState<string>('');

  // Submissions filters & detail drawer
  const [filterFormId, setFilterFormId] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedSub, setSelectedSub] = useState<any | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const [formsRes, subsRes] = await Promise.all([
        api.getInterviewForms(),
        api.getInterviewSubmissions({
          formId: filterFormId || undefined,
          status: filterStatus,
          search: searchQuery || undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
        }),
      ]);
      setForms(formsRes);
      setSubmissions(subsRes);
    } catch (err: any) {
      if (!silent) {
        setError(err?.message || 'Unable to load interview forms.');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [filterFormId, filterStatus, searchQuery, fromDate, toDate]);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (tab !== 'submissions') return;
    const timer = window.setInterval(() => {
      void loadData(true);
    }, 20000);
    return () => window.clearInterval(timer);
  }, [tab, loadData]);

  const openNewForm = () => {
    setEditingFormId(null);
    setFormTitle('');
    setFormDesc('');
    setCompanyName(branding.emailDisplayName || branding.logoText || '');
    setLogoDataUrl(branding.logoUrl || null);
    setPrivacyUrl('https://www.gsign.in/privacy');
    setNotifEnabled(true);
    setNotifEmailsRaw(currentUser?.email || '');
    setCandidateConfirm(true);
    setRetentionDays(365);
    setFields(DEFAULT_FIELDS.map((f) => ({ ...f })));
    setBuilderOpen(true);
  };

  const openEditForm = (f: any) => {
    setEditingFormId(f.id);
    setFormTitle(f.title || '');
    setFormDesc(f.description || '');
    setCompanyName(f.company_name || branding.emailDisplayName || branding.logoText || '');
    setLogoDataUrl(f.logo_data_url || null);
    setPrivacyUrl(f.privacy_policy_url || '');
    setNotifEnabled(Boolean(f.notification_enabled));
    setNotifEmailsRaw((f.notification_emails || []).join(', '));
    setCandidateConfirm(Boolean(f.send_candidate_confirmation));
    setRetentionDays(Number(f.retention_days || 365));
    setFields(
      Array.isArray(f.fields) && f.fields.length > 0
        ? f.fields.map((x: any, idx: number) => ({ ...x, order: x.order || idx + 1 }))
        : DEFAULT_FIELDS.map((x) => ({ ...x })),
    );
    setBuilderOpen(true);
  };

  const handleSaveForm = async (targetStatus?: 'draft' | 'published') => {
    if (!formTitle.trim()) {
      addToast('Validation Error', 'Form title is required.', 'error');
      return;
    }
    setSavingForm(true);
    try {
      const payload: Record<string, any> = {
        title: formTitle.trim(),
        description: formDesc.trim(),
        company_name: companyName.trim() || branding.emailDisplayName || branding.logoText || 'Company',
        logo_data_url: logoDataUrl,
        privacy_policy_url: privacyUrl.trim() || null,
        fields: fields.map((f, idx) => ({ ...f, order: idx + 1 })),
        notification_enabled: notifEnabled,
        notification_emails: notifEmailsRaw
          .split(',')
          .map((e) => e.trim())
          .filter(Boolean),
        send_candidate_confirmation: candidateConfirm,
        retention_days: retentionDays,
      };
      if (targetStatus) {
        payload.status = targetStatus;
      }

      if (editingFormId) {
        await api.updateInterviewForm(editingFormId, payload);
        addToast('Form Updated', 'Interview form saved without affecting existing submissions.', 'success');
      } else {
        await api.createInterviewForm(payload);
        addToast(
          targetStatus === 'published' ? 'Form Published' : 'Draft Saved',
          targetStatus === 'published'
            ? 'Public application link and QR code are ready!'
            : 'Interview form saved as draft.',
          'success',
        );
      }
      setBuilderOpen(false);
      await loadData();
    } catch (err: any) {
      addToast('Save Failed', err?.message || 'Unable to save interview form.', 'error');
    } finally {
      setSavingForm(false);
    }
  };

  const openQrModal = async (f: any) => {
    if (!f.public_url) {
      addToast('Not Published', 'Publish this form first to generate a QR code.', 'warning');
      return;
    }
    try {
      const [pngUrl, svgStr] = await Promise.all([
        QRCode.toDataURL(f.public_url, { width: 320, margin: 2 }),
        QRCode.toString(f.public_url, { type: 'svg', width: 320, margin: 2 }),
      ]);
      setQrDataUrl(pngUrl);
      setQrSvg(svgStr);
      setQrForm(f);
    } catch {
      addToast('QR Error', 'Unable to generate QR code.', 'error');
    }
  };

  const downloadBrandedQrPng = async () => {
    if (!qrForm || !qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 560;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(qrForm.company_name || 'Company').slice(0, 34), 240, 48);

    ctx.fillStyle = '#0284c7';
    ctx.font = '600 15px sans-serif';
    ctx.fillText(String(qrForm.title || 'Interview Application').slice(0, 42), 240, 78);

    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 80, 105, 320, 320);
      ctx.fillStyle = '#64748b';
      ctx.font = '12px sans-serif';
      ctx.fillText('Scan QR code to apply online · Powered by GSIGN', 240, 465);
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `${String(qrForm.title || 'interview-qr').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      a.click();
    };
    img.src = qrDataUrl;
  };

  const downloadBrandedQrSvg = () => {
    if (!qrForm || !qrSvg) return;
    const wrappedSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="540" viewBox="0 0 480 540">
      <rect width="480" height="540" fill="#ffffff" rx="24"/>
      <text x="240" y="46" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="bold" fill="#0f172a">${String(qrForm.company_name || '').replace(/[<>&]/g, '')}</text>
      <text x="240" y="76" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="600" fill="#0284c7">${String(qrForm.title || '').replace(/[<>&]/g, '')}</text>
      <g transform="translate(80, 100)">${qrSvg}</g>
      <text x="240" y="470" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#64748b">Scan QR code to apply online · GSIGN</text>
    </svg>`;
    const blob = new Blob([wrappedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${String(qrForm.title || 'interview-qr').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportExcelXml = () => {
    const esc = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const rowsXml = submissions
      .map(
        (s) => `<Row>
          <Cell><Data ss:Type="String">${esc(s.submission_reference)}</Data></Cell>
          <Cell><Data ss:Type="String">${esc(s.form_title)}</Data></Cell>
          <Cell><Data ss:Type="String">${esc(s.candidate_name)}</Data></Cell>
          <Cell><Data ss:Type="String">${esc(s.candidate_email || '')}</Data></Cell>
          <Cell><Data ss:Type="String">${esc(s.candidate_phone || '')}</Data></Cell>
          <Cell><Data ss:Type="String">${esc(s.position_applied || '')}</Data></Cell>
          <Cell><Data ss:Type="String">${esc(s.status)}</Data></Cell>
          <Cell><Data ss:Type="String">${esc(s.submitted_at)}</Data></Cell>
        </Row>`,
      )
      .join('');
    const xml = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Submissions"><Table><Row><Cell><Data ss:Type="String">Reference</Data></Cell><Cell><Data ss:Type="String">Form</Data></Cell><Cell><Data ss:Type="String">Candidate</Data></Cell><Cell><Data ss:Type="String">Email</Data></Cell><Cell><Data ss:Type="String">Phone</Data></Cell><Cell><Data ss:Type="String">Position</Data></Cell><Cell><Data ss:Type="String">Status</Data></Cell><Cell><Data ss:Type="String">Submitted At</Data></Cell></Row>${rowsXml}</Table></Worksheet></Workbook>`;
    const blob = new Blob([xml], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gsign-submissions-${new Date().toISOString().slice(0, 10)}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const moveField = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= fields.length) return;
    const copy = [...fields];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setFields(copy.map((f, i) => ({ ...f, order: i + 1 })));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <QrCode size={20} className="text-violet-600 dark:text-violet-400" />
            <span>Interview Forms & Candidate Submissions</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Create QR-enabled public interview forms, collect resumes securely, and manage applicants.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab('forms')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                tab === 'forms'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Forms ({forms.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('submissions')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                tab === 'submissions'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Submissions ({submissions.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('appointments')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                tab === 'appointments'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Appointments
            </button>
          </div>

          <button
            type="button"
            onClick={openNewForm}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-600 hover:from-violet-700 hover:to-violet-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <Plus size={14} />
            <span>Create Form</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: FORMS */}
      {tab === 'forms' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {!loading && forms.length === 0 && (
            <div className="col-span-full glass-panel rounded-2xl p-10 text-center space-y-3">
              <QrCode size={28} className="mx-auto text-violet-500" />
              <div className="text-sm font-semibold text-slate-800 dark:text-white">
                No interview forms created yet
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Build a custom interview application form, publish it to generate a secure QR code, and receive candidate submissions directly in GSIGN.
              </p>
              <button
                type="button"
                onClick={openNewForm}
                className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold"
              >
                Create Your First Form
              </button>
            </div>
          )}

          {forms.map((f) => (
            <div key={f.id} className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                        f.status === 'published'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : f.status === 'draft'
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {f.status}
                    </span>
                    <h3 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                      {f.title}
                    </h3>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {f.company_name} · {(f.fields || []).length} fields
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setFilterFormId(f.id);
                      setTab('submissions');
                    }}
                    className="px-2.5 py-1 rounded-xl bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 text-xs font-semibold"
                  >
                    {f.submission_count} Responses
                  </button>
                </div>

                {f.public_url && (
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-mono text-slate-600 dark:text-slate-300">
                      {f.public_url}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(f.public_url);
                          addToast('Copied', 'Public application link copied.', 'info');
                        }}
                        title="Copy link"
                        aria-label="Copy public application link"
                        className="p-1 text-slate-500 hover:text-violet-600"
                      >
                        <Copy size={13} />
                      </button>
                      <a
                        href={f.public_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open public form"
                        className="p-1 text-slate-500 hover:text-violet-600"
                      >
                        <ExternalLink size={13} />
                      </a>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                <button
                  type="button"
                  onClick={() => openEditForm(f)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
                >
                  <Edit3 size={12} />
                  <span>Edit</span>
                </button>
                {f.public_url && (
                  <button
                    type="button"
                    onClick={() => openQrModal(f)}
                    className="px-2.5 py-1.5 rounded-lg bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200/70 dark:border-violet-800 flex items-center gap-1 font-medium"
                  >
                    <QrCode size={12} />
                    <span>QR Code</span>
                  </button>
                )}
                <select
                  value={f.status}
                  onChange={async (e) => {
                    await api.updateInterviewForm(f.id, { status: e.target.value });
                    addToast('Status Updated', `Form marked ${e.target.value}.`, 'success');
                    await loadData();
                  }}
                  className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="inactive">Inactive</option>
                  <option value="closed">Closed</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm(`Delete form "${f.title}" and its submissions?`)) return;
                    await api.deleteInterviewForm(f.id);
                    await loadData();
                  }}
                  title="Delete form"
                  aria-label={`Delete form ${f.title}`}
                  className="ml-auto p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: SUBMISSIONS */}
      {tab === 'submissions' && (
        <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-2">
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0 flex-1">
              <div className="relative w-full sm:flex-1 sm:max-w-xs min-w-0">
                <Search size={13} className="absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search candidate, email, ref..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900 text-xs"
                />
              </div>

              {/* Filters Dropdown (All Forms, All Statuses, Dates) */}
              <div className="relative flex-1 sm:flex-initial">
                <button
                  type="button"
                  onClick={() => {
                    setFiltersOpen((o) => !o);
                    setExportOpen(false);
                  }}
                  className="w-full sm:w-auto px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium flex items-center justify-between sm:justify-start gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Filter size={13} className="text-slate-500 shrink-0" />
                    <span className="truncate">
                      {filterFormId || filterStatus !== 'All' || fromDate || toDate
                        ? 'Filters (Active)'
                        : 'All Forms & Statuses'}
                    </span>
                  </span>
                  <ChevronDown size={13} className="text-slate-400 shrink-0" />
                </button>

                {filtersOpen && (
                  <div className="absolute left-0 mt-2 w-72 p-3.5 rounded-2xl glass-panel-elevated border border-slate-200/80 dark:border-slate-700/80 shadow-xl z-40 space-y-3 text-xs">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Form
                      </label>
                      <select
                        value={filterFormId}
                        onChange={(e) => setFilterFormId(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      >
                        <option value="">All Forms</option>
                        {forms.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Status
                      </label>
                      <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      >
                        <option value="All">All Statuses</option>
                        {SUBMISSION_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          From
                        </label>
                        <input
                          type="date"
                          value={fromDate}
                          onChange={(e) => setFromDate(e.target.value)}
                          className="w-full px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          To
                        </label>
                        <input
                          type="date"
                          value={toDate}
                          onChange={(e) => setToDate(e.target.value)}
                          className="w-full px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setFilterFormId('');
                          setFilterStatus('All');
                          setFromDate('');
                          setToDate('');
                        }}
                        className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                      >
                        Reset filters
                      </button>
                      <button
                        type="button"
                        onClick={() => setFiltersOpen(false)}
                        className="px-3 py-1 rounded-lg bg-violet-600 text-white text-[11px] font-medium cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 text-xs shrink-0">
              {/* Export Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen((o) => !o);
                    setFiltersOpen(false);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 font-medium whitespace-nowrap cursor-pointer"
                >
                  <Download size={13} />
                  <span>Export</span>
                  <ChevronDown size={13} className="text-slate-400" />
                </button>

                {exportOpen && (
                  <div className="absolute right-0 mt-2 w-44 p-1.5 rounded-2xl glass-panel-elevated border border-slate-200/80 dark:border-slate-700/80 shadow-xl z-40 space-y-1 text-xs">
                    <a
                      href={api.getInterviewSubmissionsCsvUrl({
                        formId: filterFormId || undefined,
                        status: filterStatus,
                        search: searchQuery || undefined,
                        fromDate: fromDate || undefined,
                        toDate: toDate || undefined,
                      })}
                      onClick={() => setExportOpen(false)}
                      className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200"
                    >
                      <Download size={13} />
                      <span>Export CSV</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        exportExcelXml();
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200 text-left cursor-pointer"
                    >
                      <FileSpreadsheet size={13} />
                      <span>Export Excel</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Icon-only Refresh button (auto-refreshes every 20s) */}
              <button
                type="button"
                onClick={() => void loadData(false)}
                disabled={loading}
                aria-label="Refresh submissions"
                title="Refresh submissions (auto-refreshes every 20s)"
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[11px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2 pr-3">Ref</th>
                  <th className="py-2 pr-3">Candidate</th>
                  <th className="py-2 pr-3">Form</th>
                  <th className="py-2 pr-3">Position</th>
                  <th className="py-2 pr-3">Resume</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Submitted</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {submissions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No candidate submissions match your filters.
                    </td>
                  </tr>
                ) : (
                  submissions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                      <td className="py-2.5 pr-3 font-mono text-[11px]">{s.submission_reference}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{s.candidate_name}</div>
                        <div className="text-[11px] text-slate-500">{s.candidate_email || s.candidate_phone || '—'}</div>
                      </td>
                      <td className="py-2.5 pr-3">{s.form_title}</td>
                      <td className="py-2.5 pr-3">{s.position_applied || '—'}</td>
                      <td className="py-2.5 pr-3">
                        {s.resume_file_name ? (
                          <button
                            type="button"
                            onClick={() => api.downloadInterviewResume(s.id, s.resume_file_name)}
                            className="text-violet-600 hover:underline flex items-center gap-1"
                          >
                            <FileText size={12} />
                            <span className="truncate max-w-[110px]">{s.resume_file_name}</span>
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <select
                          value={s.status}
                          onChange={async (e) => {
                            await api.updateInterviewSubmission(s.id, { status: e.target.value });
                            await loadData();
                          }}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                        >
                          {SUBMISSION_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-500">
                        {new Date(s.submitted_at).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setScheduleSubmissionId(s.id);
                            setTab('appointments');
                          }}
                          className="text-emerald-600 hover:underline font-medium"
                        >
                          Schedule
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSub(s);
                            setNotesDraft(s.internal_notes || '');
                          }}
                          className="text-violet-600 hover:underline font-medium"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!confirm(`Delete submission ${s.submission_reference}?`)) return;
                            await api.deleteInterviewSubmission(s.id);
                            await loadData();
                          }}
                          className="text-rose-500 hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: INTERVIEW APPOINTMENTS */}
      {tab === 'appointments' && (
        <InterviewAppointmentsPanel
          submissions={submissions}
          preselectedSubmissionId={scheduleSubmissionId}
          onClearPreselect={() => setScheduleSubmissionId(null)}
        />
      )}

      {/* FORM BUILDER MODAL */}
      {builderOpen &&
        createPortal(
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6 bg-slate-950/50 backdrop-blur-sm">
            <div className="glass-panel-elevated rounded-3xl p-6 w-full max-w-3xl max-h-[88vh] overflow-y-auto space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingFormId ? 'Edit Interview Form' : 'Create Interview Form'}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewOpen(true)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1"
                >
                  <Eye size={13} />
                  <span>Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBuilderOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Form Title *</label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Software Engineer Hiring 2026"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Company Name</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Role overview and application instructions..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Notification Emails (comma-separated)</label>
                <input
                  type="text"
                  value={notifEmailsRaw}
                  onChange={(e) => setNotifEmailsRaw(e.target.value)}
                  placeholder="hr@company.com, hiring@company.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Data Retention (Days)</label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={retentionDays}
                  onChange={(e) => setRetentionDays(Number(e.target.value) || 365)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifEnabled}
                    onChange={(e) => setNotifEnabled(e.target.checked)}
                  />
                  <span>Notify company recipients on submission</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={candidateConfirm}
                    onChange={(e) => setCandidateConfirm(e.target.checked)}
                  />
                  <span>Send confirmation email to candidate</span>
                </label>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Form Fields ({fields.length})
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    setFields((prev) => [
                      ...prev,
                      {
                        id: `f-${Date.now()}`,
                        key: `custom_${prev.length + 1}`,
                        type: 'short_text',
                        label: `Custom Question ${prev.length + 1}`,
                        required: false,
                        order: prev.length + 1,
                      },
                    ])
                  }
                  className="px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 text-xs font-semibold flex items-center gap-1"
                >
                  <Plus size={12} />
                  <span>Add Field</span>
                </button>
              </div>

              {fields.map((f, idx) => (
                <div
                  key={f.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-2 text-xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <select
                      value={f.type}
                      onChange={(e) =>
                        setFields((prev) =>
                          prev.map((x) => (x.id === f.id ? { ...x, type: e.target.value } : x)),
                        )
                      }
                      className="sm:col-span-4 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      {FIELD_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={f.label}
                      onChange={(e) =>
                        setFields((prev) =>
                          prev.map((x) => (x.id === f.id ? { ...x, label: e.target.value } : x)),
                        )
                      }
                      placeholder="Field label"
                      className="sm:col-span-5 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <label className="sm:col-span-2 flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={f.required}
                        onChange={(e) =>
                          setFields((prev) =>
                            prev.map((x) => (x.id === f.id ? { ...x, required: e.target.checked } : x)),
                          )
                        }
                      />
                      <span>Required</span>
                    </label>
                    <div className="sm:col-span-1 flex items-center justify-end gap-1">
                      <button type="button" onClick={() => moveField(idx, -1)} className="p-1 text-slate-400 hover:text-slate-700">
                        <ArrowUp size={12} />
                      </button>
                      <button type="button" onClick={() => moveField(idx, 1)} className="p-1 text-slate-400 hover:text-slate-700">
                        <ArrowDown size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setFields((prev) => prev.filter((x) => x.id !== f.id))}
                        className="p-1 text-rose-500"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                  {(f.type === 'single_choice' || f.type === 'multiple_choice') && (
                    <input
                      type="text"
                      value={(f.options || []).join(', ')}
                      onChange={(e) =>
                        setFields((prev) =>
                          prev.map((x) =>
                            x.id === f.id
                              ? {
                                  ...x,
                                  options: e.target.value
                                    .split(',')
                                    .map((o) => o.trim())
                                    .filter(Boolean),
                                }
                              : x,
                          ),
                        )
                      }
                      placeholder="Options (comma-separated, e.g. Remote, Hybrid, Onsite)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={savingForm}
                onClick={() => handleSaveForm('draft')}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={savingForm}
                onClick={() => handleSaveForm('published')}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-600 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <CheckCircle2 size={14} />
                <span>{editingFormId ? 'Save & Publish' : 'Publish Form & Generate QR'}</span>
              </button>
            </div>
          </div>
        </div>,
          document.body,
        )}

      {/* PREVIEW MODAL */}
      {previewOpen &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <div className="glass-panel-elevated rounded-3xl p-6 max-w-lg w-full max-h-[85vh] overflow-y-auto space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-violet-600">Candidate Form Preview</span>
              <button type="button" onClick={() => setPreviewOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-500">{companyName || 'Company'}</div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{formTitle || 'Untitled Form'}</h3>
              {formDesc && <p className="text-xs text-slate-500 mt-1">{formDesc}</p>}
            </div>
            <div className="space-y-3">
              {fields.map((f) => (
                <div key={f.id} className="space-y-1 text-xs">
                  <div className="font-semibold">
                    {f.label} {f.required && <span className="text-rose-500">*</span>}
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-slate-400">
                    {f.type === 'resume_upload' ? 'Resume upload (PDF/DOC/DOCX)' : `Input (${f.type})`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>,
          document.body,
        )}

      {/* QR CODE MODAL */}
      {qrForm &&
        createPortal(
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
            <div className="glass-panel-elevated rounded-3xl p-6 max-w-md w-full text-center space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Interview QR Code</h3>
              <button type="button" onClick={() => setQrForm(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-2">
              <div className="text-sm font-bold text-slate-900">{qrForm.company_name}</div>
              <div className="text-xs font-semibold text-violet-600">{qrForm.title}</div>
              {qrDataUrl && <img src={qrDataUrl} alt="Interview QR Code" className="mx-auto w-56 h-56" />}
              <div className="text-[10px] text-slate-400 font-mono break-all">{qrForm.public_url}</div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={downloadBrandedQrPng}
                className="px-3 py-2 rounded-xl bg-slate-900 text-white font-medium flex items-center justify-center gap-1.5"
              >
                <Download size={13} />
                <span>Download PNG</span>
              </button>
              <button
                type="button"
                onClick={downloadBrandedQrSvg}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-medium flex items-center justify-center gap-1.5"
              >
                <Download size={13} />
                <span>Download SVG</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-medium flex items-center justify-center gap-1.5"
              >
                <Printer size={13} />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const updated = await api.regenerateInterviewFormToken(qrForm.id);
                  addToast('Link Regenerated', 'Old QR link invalidated and new token issued.', 'info');
                  await openQrModal(updated);
                  await loadData();
                }}
                className="px-3 py-2 rounded-xl border border-amber-300 text-amber-700 font-medium flex items-center justify-center gap-1.5"
              >
                <RefreshCw size={13} />
                <span>Regenerate</span>
              </button>
            </div>
          </div>
        </div>,
          document.body,
        )}

      {/* SUBMISSION DETAIL MODAL */}
      {selectedSub &&
        createPortal(
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
            <div className="glass-panel-elevated rounded-3xl p-6 max-w-xl w-full max-h-[88vh] overflow-y-auto space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="font-mono text-[11px] text-violet-600">{selectedSub.submission_reference}</div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {selectedSub.candidate_name}
                </h3>
              </div>
              <button type="button" onClick={() => setSelectedSub(null)}>
                <X size={16} />
              </button>
            </div>

            {selectedSub.resume_file_name && (
              <div className="p-3 rounded-xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200/70 dark:border-violet-800 flex items-center justify-between">
                <span className="font-medium">Resume: {selectedSub.resume_file_name}</span>
                <button
                  type="button"
                  onClick={() => api.downloadInterviewResume(selectedSub.id, selectedSub.resume_file_name)}
                  className="px-3 py-1 rounded-lg bg-violet-600 text-white font-semibold"
                >
                  Download Resume
                </button>
              </div>
            )}

            <div className="space-y-2">
              {(selectedSub.answers_json || []).map((a: any, i: number) => (
                <div key={i} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500">{a.label}</div>
                  <div className="font-medium text-slate-900 dark:text-white mt-0.5">{a.value || '—'}</div>
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="font-semibold block">Internal Hiring Notes</label>
              <textarea
                rows={3}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Add interviewer notes or feedback..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    const updated = await api.updateInterviewSubmission(selectedSub.id, {
                      internal_notes: notesDraft,
                    });
                    setSelectedSub({ ...selectedSub, ...updated });
                    addToast('Notes Saved', 'Internal candidate notes updated.', 'success');
                    await loadData();
                  }}
                  className="px-4 py-1.5 rounded-xl bg-slate-900 text-white font-semibold"
                >
                  Save Notes
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
};
