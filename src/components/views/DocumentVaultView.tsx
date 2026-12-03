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

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      addToast('Missing File', 'Select a file to upload.', 'warning');
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const allowedExts = new Set(['pdf', 'png', 'jpg', 'jpeg', 'docx', 'txt']);
    if (!allowedExts.has(ext)) {
      addToast(
        'Unsupported File Type',
        'Allowed formats: PDF, PNG, JPEG, DOCX, and TXT.',
        'error',
      );
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      addToast('File Too Large', 'Maximum allowed file size is 15 MB.', 'error');
      return;
    }
    setUploading(true);
    try {
      await api.uploadVaultDocument(file, uploadMeta);
      addToast('Uploaded', `${file.name} stored securely in private vault.`, 'success');
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setUploadMeta({ ...uploadMeta, title: '', description: '', expiry_date: '' });
      await load();
    } catch (err: any) {
      addToast('Upload Failed', err.message, 'error');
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
      addToast('Error', err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FolderLock size={20} className="text-brand-600" />
            Client &amp; Employee Document Vault
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Private S3/R2 document storage with categories, expiry tracking, verification workflow, and audit logging.
          </p>
        </div>
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => handleBulkVerify('verified')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer">
              Verify Selected ({selectedIds.length})
            </button>
            <button type="button" onClick={() => handleBulkVerify('rejected')} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer">
              Reject Selected
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleUpload} className="glass-panel rounded-2xl p-4 space-y-3 text-xs">
        <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
          <Upload size={14} className="text-brand-600" /> Upload Document to Private Vault
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <select value={uploadMeta.owner_type} onChange={(e) => setUploadMeta({ ...uploadMeta, owner_type: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <option value="employee">Employee Document</option>
            <option value="client">Client Document</option>
            <option value="company">Company Document</option>
          </select>
          {uploadMeta.owner_type === 'employee' ? (
            <select value={uploadMeta.employee_id} onChange={(e) => setUploadMeta({ ...uploadMeta, employee_id: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <option value="">Select Employee (Optional)</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.full_name} ({emp.employee_code})</option>
              ))}
            </select>
          ) : (
            <input placeholder="Client Name" value={uploadMeta.client_name} onChange={(e) => setUploadMeta({ ...uploadMeta, client_name: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
          )}
          <select value={uploadMeta.category} onChange={(e) => setUploadMeta({ ...uploadMeta, category: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input type="date" title="Expiry Date" value={uploadMeta.expiry_date} onChange={(e) => setUploadMeta({ ...uploadMeta, expiry_date: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
          <input placeholder="Document Title" value={uploadMeta.title} onChange={(e) => setUploadMeta({ ...uploadMeta, title: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
          <input placeholder="Folder (e.g. KYC, 2026)" value={uploadMeta.folder_name} onChange={(e) => setUploadMeta({ ...uploadMeta, folder_name: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.docx,.txt,application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
          <button type="submit" disabled={uploading} className="glass-btn-primary px-4 py-2 rounded-lg font-semibold cursor-pointer">
            {uploading ? 'Uploading…' : 'Upload Privately'}
          </button>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Supported formats: PDF, PNG, JPEG, DOCX, TXT (max 15 MB).
        </p>
      </form>

      <div className="glass-panel rounded-2xl p-4 flex flex-wrap gap-3 items-center text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, file, client, or employee..." className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <option value="">All Verification States</option>
          <option value="pending_review">Pending Review</option>
          <option value="verified">Verified</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      <div className="glass-panel rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading vault documents…</div>
        ) : docs.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">No documents match the current filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-3"><input type="checkbox" onChange={(e) => setSelectedIds(e.target.checked ? docs.map((d) => d.id) : [])} /></th>
                  <th className="py-3 px-3 font-semibold">Document</th>
                  <th className="py-3 px-3 font-semibold">Owner / Category</th>
                  <th className="py-3 px-3 font-semibold">Status &amp; Expiry</th>
                  <th className="py-3 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {docs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                    <td className="py-3 px-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(doc.id)}
                        onChange={(e) => setSelectedIds((prev) => e.target.checked ? [...prev, doc.id] : prev.filter((x) => x !== doc.id))}
                      />
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{doc.title}</div>
                      <div className="text-[11px] text-slate-500">{doc.file_name} · {doc.folder_name}</div>
                    </td>
                    <td className="py-3 px-3 text-[11px]">
                      <div>{doc.employee_name || doc.client_name || doc.owner_type}</div>
                      <div className="text-slate-500">{doc.category}</div>
                    </td>
                    <td className="py-3 px-3 text-[11px]">
                      <span className={`px-2 py-0.5 rounded-full font-semibold ${
                        doc.verification_status === 'verified'
                          ? 'bg-emerald-50 text-emerald-700'
                          : doc.verification_status === 'rejected'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-700'
                      }`}>
                        {doc.verification_status}
                      </span>
                      {doc.expiry_date && <div className="text-slate-500 mt-0.5">Exp: {String(doc.expiry_date).slice(0, 10)}</div>}
                    </td>
                    <td className="py-3 px-3 text-right space-x-1.5">
                      <button type="button" title="Preview" onClick={() => api.downloadVaultDocument(doc.id, doc.file_name, true)} className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 cursor-pointer"><Eye size={13} /></button>
                      <button type="button" title="Download" onClick={() => api.downloadVaultDocument(doc.id, doc.file_name, false)} className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 cursor-pointer"><Download size={13} /></button>
                      <button type="button" title="Verify" onClick={async () => { await api.verifyVaultDocument(doc.id, 'verified'); await load(); }} className="p-1.5 rounded border border-emerald-200 text-emerald-600 hover:bg-emerald-50 cursor-pointer"><CheckCircle2 size={13} /></button>
                      <button type="button" title="Reject" onClick={async () => { const c = window.prompt('Rejection reason:') || ''; await api.verifyVaultDocument(doc.id, 'rejected', c); await load(); }} className="p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"><XCircle size={13} /></button>
                      <button type="button" title="Delete" onClick={async () => { await api.deleteVaultDocument(doc.id); await load(); }} className="p-1.5 rounded border border-slate-200 text-slate-500 hover:text-rose-600 cursor-pointer"><Trash2 size={13} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
