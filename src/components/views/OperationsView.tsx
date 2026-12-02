import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Download, Plus, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export const OperationsView: React.FC = () => {
  const { addToast } = useApp();
  const [dashboard, setDashboard] = useState<any | null>(null);
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [newTask, setNewTask] = useState({ title: '', category: 'joining', priority: 'medium', due_date: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, t] = await Promise.all([
        api.getOperationsDashboard({ fromDate: fromDate || undefined, toDate: toDate || undefined }),
        api.listOperationalTasks(),
      ]);
      setDashboard(d);
      setTasks(Array.isArray(t) ? t : []);
    } catch (err: any) {
      addToast('Operations Error', err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, addToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title.trim()) return;
    try {
      await api.createOperationalTask(newTask);
      addToast('Task Created', newTask.title, 'success');
      setNewTask({ title: '', category: 'joining', priority: 'medium', due_date: '' });
      await load();
    } catch (err: any) {
      addToast('Error', err.message, 'error');
    }
  };

  const s = dashboard?.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity size={20} className="text-brand-600" />
            Operational Tracking
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Joining schedules, probation reviews, expiring documents, and operational task execution.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
          <button type="button" onClick={() => api.exportOperationalTasksCsv()} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1 cursor-pointer">
            <Download size={13} /> Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        {[
          ['Weekly Joiners', s.upcoming_weekly_joiners ?? 0],
          ['Monthly Joiners', s.upcoming_monthly_joiners ?? 0],
          ['Awaiting Docs', s.awaiting_documents ?? 0],
          ['Pending Verify', s.awaiting_verification ?? 0],
          ['Probation Ending', s.probation_ending_soon ?? 0],
          ['Overdue Tasks', s.overdue_tasks ?? 0],
        ].map(([label, val]) => (
          <div key={String(label)} className="glass-panel rounded-xl p-3.5">
            <div className="text-[11px] text-slate-500">{label}</div>
            <div className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">{val}</div>
          </div>
        ))}
      </div>

      <form onSubmit={handleCreateTask} className="glass-panel rounded-2xl p-4 flex flex-wrap gap-2.5 items-center text-xs">
        <input
          required
          placeholder="New operational task title..."
          value={newTask.title}
          onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
          className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        />
        <select value={newTask.category} onChange={(e) => setNewTask({ ...newTask, category: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <option value="joining">Joining</option>
          <option value="probation_review">Probation Review</option>
          <option value="document_expiry">Document Expiry</option>
          <option value="onboarding">Onboarding</option>
          <option value="general">General</option>
        </select>
        <select value={newTask.priority} onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>
        <input type="date" value={newTask.due_date} onChange={(e) => setNewTask({ ...newTask, due_date: e.target.value })} className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
        <button type="submit" className="glass-btn-primary px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1 cursor-pointer">
          <Plus size={14} /> Add Task
        </button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-panel rounded-2xl p-4 space-y-2.5 text-xs">
          <div className="font-bold text-slate-900 dark:text-white">Operational Tasks ({tasks.length})</div>
          {loading ? (
            <div className="text-slate-500">Loading…</div>
          ) : tasks.length === 0 ? (
            <div className="text-slate-500">No operational tasks created yet.</div>
          ) : (
            tasks.map((t) => (
              <div key={t.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    {t.title}
                    {t.is_overdue && <AlertTriangle size={12} className="text-rose-500" />}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {t.category} · {t.priority} {t.due_date ? `· Due ${String(t.due_date).slice(0, 10)}` : ''}
                  </div>
                </div>
                {t.status !== 'completed' ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.updateOperationalTask(t.id, { status: 'completed' });
                      await load();
                    }}
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 size={12} /> Complete
                  </button>
                ) : (
                  <span className="text-emerald-600 font-semibold">Completed</span>
                )}
              </div>
            ))
          )}
        </div>

        <div className="glass-panel rounded-2xl p-4 space-y-2.5 text-xs">
          <div className="font-bold text-slate-900 dark:text-white">
            Probation Ending Soon ({dashboard?.probation_ending_soon?.length || 0})
          </div>
          {(dashboard?.probation_ending_soon || []).length === 0 ? (
            <div className="text-slate-500">No probation reviews due in the next 30 days.</div>
          ) : (
            dashboard.probation_ending_soon.map((p: any) => (
              <div key={p.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <div className="font-semibold">{p.full_name}</div>
                  <div className="text-[11px] text-slate-500">{p.employee_code} · {p.designation}</div>
                </div>
                <div className="text-[11px] font-mono text-amber-600">
                  Ends {String(p.probation_end_date).slice(0, 10)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
