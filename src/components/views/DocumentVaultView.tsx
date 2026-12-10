import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FolderLock,
  Upload,
  Download,
  CheckCircle2,
  XCircle,
  Trash2,
  Search,
  Eye,
  FileText,
  X,
  RotateCcw,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

const CATEGORIES = [
  'Identity documents',
  'Address proof',
  'PAN and tax documents',
  'Employment documents',
  'Educational certificates',
  'Signed Offer Letters',
  'Agreements',
  'Experience certificates',
  'Other supporting documents',
];

const ALLOWED_EXTS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'docx', 'txt']);
const MAX_FILE_BYTES = 15 * 1024 * 1024;

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatStatusLabel(status?: string): string {
  if (status === 'verified') return 'Verified';
  if (status === 'rejected') return 'Rejected';
  return 'Pending Review';
}

export const DocumentVaultView: React.FC = () => {
  const { addToast } = useApp();
  const [docs, setDocs] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploadMeta, setUploadMeta] = useState({
    owner_type: 'employee',
    employee_id: '',
    client_name: '',
    category: 'Identity documents',
    folder_name: 'General',
    title: '',
    description: '',
    expiry_date: '',
  });
  const [uploading, setUploading] = useState(false);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rows, emps] = await Promise.all([
        api.listVaultDocuments({
          search,
          category,
          verification_status: statusFilter,
        }),
        api.listEmployees().catch(() => []),
      ]);
      setDocs(Array.isArray(rows) ? rows : []);
      setEmployees(Array.isArray(emps) ? emps : []);
    } catch (err: any) {
      addToast('Vault Error', err.message || 'Failed to load vault documents.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, category, statusFilter, addToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectFile = (candidate: File | null) => {
    if (!candidate) {
      setFile(null);
      return;
    }
    const ext = candidate.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXTS.has(ext)) {
      addToast(
        'Unsupported File Type',
        'Please choose a PDF, PNG, JPEG, DOCX, or TXT file.',
        'error',
      );
      return;
    }
    if (candidate.size > MAX_FILE_BYTES) {
      addToast('File Too Large', 'Maximum allowed file size is 15 MB.', 'error');
      return;
    }
    setFile(candidate);
    if (!uploadMeta.title.trim()) {
      const baseName = candidate.name.replace(/\.[^/.]+$/, '');
      setUploadMeta((prev) => ({ ...prev, title: baseName }));
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0] || null;
    selectFile(dropped);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      addToast('Missing File', 'Drop or select a file to upload.', 'warning');
      return;
    }
    setUploading(true);
    try {
      await api.uploadVaultDocument(file, uploadMeta);
      addToast('Uploaded', `${file.name} stored securely in private vault.`, 'success');
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setUploadMeta((prev) => ({ ...prev, title: '', description: '', expiry_date: '' }));
      await load();
    } catch (err: any) {
      addToast('Upload Failed', err.message || 'Could not upload document.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleBulkVerify = async (status: 'verified' | 'rejected') => {
    if (selectedIds.length === 0) return;
    try {
      await api.bulkVerifyVaultDocuments(selectedIds, status);
      addToast('Bulk Updated', `${selectedIds.length} document(s) marked ${status}.`, 'success');
      setSelectedIds([]);
      await load();
    } catch (err: any) {
      addToast('Error', err.message || 'Bulk action failed.', 'error');
    }
  };

  const runDocAction = async (docId: string, fn: () => Promise<void>) => {
    setBusyDocId(docId);
    try {
      await fn();
    } catch (err: any) {
      addToast('Action Failed', err.message || 'Operation failed.', 'error');
    } finally {
      setBusyDocId(null);
    }
  };

  const hasFilters = Boolean(search || category || statusFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FolderLock size={20} className="text-brand-600" />
            Client &amp; Employee Document Vault
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Encrypted private storage with expiry tracking, verification workflow, and immutable audit logging.
          </p>
        </div>
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleBulkVerify('verified')}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
            >
              Verify Selected ({selectedIds.length})
            </button>
            <button
              type="button"
              onClick={() => handleBulkVerify('rejected')}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition cursor-pointer"
            >
              Reject Selected
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleUpload} className="glass-panel rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 text-sm">
            <Upload size={15} className="text-brand-600" /> Upload Document to Private Vault
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
            <ShieldCheck size={13} /> SHA-256 Verified
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">Owner Type</span>
            <select
              value={uploadMeta.owner_type}
              onChange={(e) => setUploadMeta({ ...uploadMeta, owner_type: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            >
              <option value="employee">Employee Document</option>
              <option value="client">Client Document</option>
              <option value="company">Company Document</option>
            </select>
          </label>

          {uploadMeta.owner_type === 'employee' ? (
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">Employee (Optional)</span>
              <select
                value={uploadMeta.employee_id}
                onChange={(e) => setUploadMeta({ ...uploadMeta, employee_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              >
                <option value="">Select Employee (Optional)</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name} ({emp.employee_code})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {uploadMeta.owner_type === 'client' ? 'Client Name' : 'Entity / Department'}
              </span>
              <input
                placeholder={uploadMeta.owner_type === 'client' ? 'e.g. Acme Corp' : 'e.g. Genemax'}
                value={uploadMeta.client_name}
                onChange={(e) => setUploadMeta({ ...uploadMeta, client_name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
            </label>
          )}

          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">Category</span>
            <select
              value={uploadMeta.category}
              onChange={(e) => setUploadMeta({ ...uploadMeta, category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">Document Title</span>
            <input
              placeholder="e.g. Signed NDA 2026"
              value={uploadMeta.title}
              onChange={(e) => setUploadMeta({ ...uploadMeta, title: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">Folder</span>
            <input
              placeholder="e.g. KYC, 2026"
              value={uploadMeta.folder_name}
              onChange={(e) => setUploadMeta({ ...uploadMeta, folder_name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">Expiry Date (Optional)</span>
            <input
              type="date"
              value={uploadMeta.expiry_date}
              onChange={(e) => setUploadMeta({ ...uploadMeta, expiry_date: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            />
          </label>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => !file && fileInputRef.current?.click()}
          className={`rounded-xl border-2 border-dashed p-4 transition flex flex-wrap items-center justify-between gap-3 ${
            dragActive
              ? 'border-brand-500 bg-brand-500/10'
              : file
                ? 'border-brand-400/60 bg-brand-500/5'
                : 'border-slate-200 dark:border-slate-800 hover:border-brand-400/60 cursor-pointer'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.docx,.txt,application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            onChange={(e) => selectFile(e.target.files?.[0] || null)}
            className="hidden"
          />

          {file ? (
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-brand-500/15 text-brand-600 dark:text-brand-300 flex items-center justify-center shrink-0">
                <FileText size={18} />
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 dark:text-white truncate">{file.name}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {formatBytes(file.size)} · Ready for private upload
                </div>
              </div>
              <button
                type="button"
                title="Remove file"
                onClick={(e) => {
                  e.stopPropagation();
                  setFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-300 flex items-center justify-center shrink-0">
                <Upload size={17} />
              </div>
              <div>
                <div className="font-medium text-slate-700 dark:text-slate-200">
                  Drag &amp; drop a document here, or <span className="text-brand-600 dark:text-brand-400 underline">browse</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Supported formats: PDF, PNG, JPEG, DOCX, TXT (max 15 MB)
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={uploading || !file}
            onClick={(e) => e.stopPropagation()}
            className="glass-btn-primary px-5 py-2.5 rounded-xl font-semibold inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            {uploading ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Uploading…
              </>
            ) : (
              <>
                <Upload size={14} /> Upload Privately
              </>
            )}
          </button>
        </div>
      </form>

      <div className="glass-panel rounded-2xl p-4 flex flex-wrap gap-3 items-center text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, file, client, or employee..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <option value="">All Verification States</option>
          <option value="pending_review">Pending Review</option>
          <option value="verified">Verified</option>
          <option value="rejected">Rejected</option>
        </select>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategory('');
              setStatusFilter('');
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw size={13} /> Reset
          </button>
        )}
      </div>

      <div className="glass-panel rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
            ))}
          </div>
        ) : docs.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto">
              <FolderLock size={20} />
            </div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {hasFilters ? 'No matching documents found' : 'Your private vault is empty'}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {hasFilters
                ? 'Try clearing or adjusting your search and filter criteria.'
                : 'Upload employee KYC, signed offer letters, or client documents above to get started.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 dark:bg-slate-900/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-3">
                    <input
                      type="checkbox"
                      checked={docs.length > 0 && selectedIds.length === docs.length}
                      onChange={(e) => setSelectedIds(e.target.checked ? docs.map((d) => d.id) : [])}
                    />
                  </th>
                  <th className="py-3 px-3 font-semibold">Document</th>
                  <th className="py-3 px-3 font-semibold">Owner / Category</th>
                  <th className="py-3 px-3 font-semibold">Status &amp; Expiry</th>
                  <th className="py-3 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {docs.map((doc) => {
                  const isBusy = busyDocId === doc.id;
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition">
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(doc.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, doc.id] : prev.filter((x) => x !== doc.id),
                            )
                          }
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{doc.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {doc.file_name} · {doc.folder_name} · {formatBytes(Number(doc.byte_size))}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[11px]">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {doc.employee_name || doc.client_name || doc.owner_type}
                        </div>
                        <div className="text-slate-500">{doc.category}</div>
                      </td>
                      <td className="py-3 px-3 text-[11px]">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-semibold ${
                            doc.verification_status === 'verified'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : doc.verification_status === 'rejected'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {formatStatusLabel(doc.verification_status)}
                        </span>
                        {doc.expiry_date && (
                          <div className="text-slate-500 mt-1">Exp: {String(doc.expiry_date).slice(0, 10)}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          title="Preview"
                          aria-label={`Preview ${doc.title}`}
                          disabled={isBusy}
                          onClick={() => runDocAction(doc.id, () => api.downloadVaultDocument(doc.id, doc.file_name, true))}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                        >
                          <Eye size={13} />
                        </button>
                        <button
                          type="button"
                          title="Download"
                          aria-label={`Download ${doc.title}`}
                          disabled={isBusy}
                          onClick={() => runDocAction(doc.id, () => api.downloadVaultDocument(doc.id, doc.file_name, false))}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                        >
                          <Download size={13} />
                        </button>
                        <button
                          type="button"
                          title="Verify"
                          aria-label={`Verify ${doc.title}`}
                          disabled={isBusy}
                          onClick={() =>
                            runDocAction(doc.id, async () => {
                              await api.verifyVaultDocument(doc.id, 'verified');
                              addToast('Verified', `${doc.title} marked verified.`, 'success');
                              await load();
                            })
                          }
                          className="p-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 size={13} />
                        </button>
                        <button
                          type="button"
                          title="Reject"
                          aria-label={`Reject ${doc.title}`}
                          disabled={isBusy}
                          onClick={() => {
                            const reason = window.prompt('Rejection reason (optional):');
                            if (reason === null) return;
                            void runDocAction(doc.id, async () => {
                              await api.verifyVaultDocument(doc.id, 'rejected', reason);
                              addToast('Rejected', `${doc.title} marked rejected.`, 'info');
                              await load();
                            });
                          }}
                          className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle size={13} />
                        </button>
                        {confirmDeleteId === doc.id ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runDocAction(doc.id, async () => {
                                await api.deleteVaultDocument(doc.id);
                                setConfirmDeleteId(null);
                                addToast('Deleted', `${doc.title} removed from vault.`, 'info');
                                await load();
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            title="Delete"
                            aria-label={`Delete ${doc.title}`}
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(doc.id)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
