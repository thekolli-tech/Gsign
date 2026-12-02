import React, { useCallback, useEffect, useState } from 'react';
import { MessageSquarePlus, Search } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export const InternalNotesView: React.FC = () => {
  const { addToast } = useApp();
  const [notes, setNotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [targetType, setTargetType] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [form, setForm] = useState({
    target_type: 'agreement',
    target_id: '',
    note_kind: 'query',
    title: '',
    body: '',
    priority: 'medium',
    follow_up_date: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.listOperationalNotes({
        target_type: targetType,
        status: statusFilter,
        search,
      });
      setNotes(Array.isArray(rows) ? rows : []);
    } catch (err: any) {
      addToast('Notes Error', err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [targetType, statusFilter, search, addToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.target_id.trim() || !form.body.trim()) return;
    try {
      await api.createOperationalNote(form);
      addToast('Saved', 'Internal note/query created (private to workspace).', 'success');
      setForm({ ...form, target_id: '', title: '', body: '', follow_up_date: '' });
      await load();
    } catch (err: any) {
      addToast('Error', err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <MessageSquarePlus size={20} className="text-brand-600" />
          Internal Notes, Comments &amp; Queries
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Private internal collaboration across agreements, employees, onboarding, and clients. Never exposed to external recipient portals.
        </p>
      </div>

      <form onSubmit={handleCreate} className="glass-panel rounded-2xl p-4 space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <select value={form.target_type} onChange={(e) => setForm({ ...form, target_type: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <option value="agreement">Agreement</option>
            <option value="employee">Employee</option>
            <option value="onboarding">Onboarding</option>
            <option value="client">Client</option>
            <option value="vault_document">Vault Document</option>
          </select>
          <input required placeholder="Reference / Target ID (e.g. AGR-2026-...)" value={form.target_id} onChange={(e) => setForm({ ...form, target_id: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
          <select value={form.note_kind} onChange={(e) => setForm({ ...form, note_kind: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <option value="note">Internal Note</option>
            <option value="comment">Comment</option>
            <option value="query">Operational Query</option>
          </select>
          <input type="date" title="Follow-up Date" value={form.follow_up_date} onChange={(e) => setForm({ ...form, follow_up_date: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
        </div>
        <input placeholder="Subject / Title (Optional)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
        <div className="flex gap-2">
          <input required placeholder="Write private internal note, comment, or query..." value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
          <button type="submit" className="glass-btn-primary px-4 py-2 rounded-lg font-semibold cursor-pointer">Post Private Note</button>
        </div>
      </form>

      <div className="glass-panel rounded-2xl p-4 flex flex-wrap gap-3 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes and queries..." className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
        </div>
        <select value={targetType} onChange={(e) => setTargetType(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <option value="">All Targets</option>
          <option value="agreement">Agreement</option>
          <option value="employee">Employee</option>
          <option value="onboarding">Onboarding</option>
          <option value="client">Client</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <option value="">All Statuses</option>
          {['Open', 'Assigned', 'In Progress', 'Resolved', 'Closed'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <div className="space-y-2.5 text-xs">
        {loading ? (
          <div className="glass-panel rounded-xl p-6 text-center text-slate-500">Loading internal notes…</div>
        ) : notes.length === 0 ? (
          <div className="glass-panel rounded-xl p-8 text-center text-slate-500">No internal notes or queries yet.</div>
        ) : (
          notes.map((n) => (
            <div key={n.id} className="glass-panel rounded-xl p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-slate-900 dark:text-white">
                  [{n.note_kind.toUpperCase()}] {n.title || `${n.target_type}: ${n.target_id}`}
                </div>
                <select
                  value={n.status}
                  onChange={async (e) => {
                    await api.updateOperationalNote(n.id, { status: e.target.value });
                    await load();
                  }}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                >
                  {['Open', 'Assigned', 'In Progress', 'Resolved', 'Closed'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <p className="text-slate-700 dark:text-slate-300">{n.body}</p>
              <div className="text-[11px] text-slate-400">
                By {n.author_name} ({n.author_role}) · Target: {n.target_type} ({n.target_id})
                {n.follow_up_date ? ` · Follow-up: ${String(n.follow_up_date).slice(0, 10)}` : ''}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
