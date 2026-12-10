import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Archive,
  Briefcase,
  CheckCircle2,
  Rocket,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export const EmployeesView: React.FC = () => {
  const { setActiveView, addToast } = useApp();
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [autoCreate, setAutoCreate] = useState(false);
  const [selected, setSelected] = useState<any | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    department: 'HR',
    designation: '',
    employment_type: 'Full-time',
    joining_date: '',
    probation_end_date: '',
    reporting_manager: '',
    work_location: '',
    salary_compensation: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
  });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rows, settings] = await Promise.all([
        api.listEmployees({ search: search || undefined, status: statusFilter || undefined }),
        api.getEmployeeSettings().catch(() => ({ auto_create_employee_on_offer_sign: false })),
      ]);
      setEmployees(Array.isArray(rows) ? rows : []);
      setAutoCreate(Boolean(settings.auto_create_employee_on_offer_sign));
    } catch (err: any) {
      setError(err.message || 'Failed to load employees.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.createEmployee(form);
      addToast('Employee Created', `${form.full_name} added to Employee Records.`, 'success');
      setShowCreate(false);
      setForm({
        full_name: '',
        email: '',
        phone: '',
        department: 'HR',
        designation: '',
        employment_type: 'Full-time',
        joining_date: '',
        probation_end_date: '',
        reporting_manager: '',
        work_location: '',
        salary_compensation: '',
        emergency_contact_name: '',
        emergency_contact_phone: '',
      });
      await load();
    } catch (err: any) {
      addToast('Error', err.message || 'Could not create employee.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openProfile = async (id: string) => {
    try {
      const detail = await api.getEmployee(id);
      setSelected(detail);
    } catch (err: any) {
      addToast('Error', err.message || 'Could not load employee profile.', 'error');
    }
  };

  const startOnboarding = async (empId: string) => {
    setBusy(true);
    try {
      const res = await api.createOnboarding({ employee_id: empId });
      addToast('Onboarding Started', 'Onboarding portal link generated.', 'success');
      if (res?.portal_url) {
        navigator.clipboard?.writeText(res.portal_url).catch(() => {});
      }
      setSelected(null);
      setActiveView('onboarding');
    } catch (err: any) {
      addToast('Onboarding Error', err.message || 'Failed to start onboarding.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users size={20} className="text-brand-600" />
            Employee Records
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            HR employee directory, Offer Letter conversions, probation dates, and compensation (role-restricted).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 cursor-pointer">
            <input
              type="checkbox"
              checked={autoCreate}
              onChange={async (e) => {
                const next = e.target.checked;
                setAutoCreate(next);
                try {
                  await api.updateEmployeeSettings(next);
                  addToast('Setting Saved', 'Offer Letter auto-conversion setting updated.', 'success');
                } catch (err: any) {
                  setAutoCreate(!next);
                  addToast('Error', err.message, 'error');
                }
              }}
              className="rounded border-slate-300 text-brand-600"
            />
            <span className="text-slate-700 dark:text-slate-300">Auto-create from signed Offer Letter</span>
          </label>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="glass-btn-primary px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={14} /> Add Employee
          </button>
        </div>
      </div>

      <div className="glass-panel rounded-2xl p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, employee code, or designation..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <option value="">All Statuses</option>
          {['Offer Accepted', 'Onboarding', 'Active', 'On Probation', 'Confirmed', 'On Leave', 'Notice Period', 'Exited'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="glass-panel rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading employee records…</div>
        ) : employees.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Briefcase size={24} className="mx-auto text-slate-400" />
            <div className="text-sm font-medium text-slate-700 dark:text-slate-300">No employee records yet</div>
            <p className="text-xs text-slate-500">
              Create an employee manually or convert a signed Offer Letter from Agreement Details.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Employee</th>
                  <th className="py-3 px-4 font-semibold">Role & Dept</th>
                  <th className="py-3 px-4 font-semibold">Joining & Probation</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Offer Link</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{emp.full_name}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{emp.employee_code} · {emp.email}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800 dark:text-slate-200">{emp.designation || '—'}</div>
                      <div className="text-[11px] text-slate-500">{emp.department} · {emp.employment_type}</div>
                    </td>
                    <td className="py-3 px-4 text-[11px] text-slate-600 dark:text-slate-400">
                      <div>Join: {emp.joining_date ? String(emp.joining_date).slice(0, 10) : 'TBD'}</div>
                      {emp.probation_end_date && (
                        <div>Probation End: {String(emp.probation_end_date).slice(0, 10)}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300">
                        {emp.employment_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[11px] font-mono text-slate-500">
                      {emp.offer_agreement_number || 'Manual'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => openProfile(emp.id)}
                        className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        View
                      </button>
                      {!emp.onboarding_id && (
                        <button
                          type="button"
                          onClick={() => startOnboarding(emp.id)}
                          className="px-2.5 py-1 rounded-md bg-brand-600 text-white text-[11px] font-medium hover:bg-brand-700 cursor-pointer"
                        >
                          Onboard
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="w-full max-w-xl glass-panel rounded-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Create Employee Record</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input required placeholder="Full Name *" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
              <input required type="email" placeholder="Email *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
              <input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
              <input placeholder="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
              <input placeholder="Designation" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
              <input placeholder="Employment Type" value={form.employment_type} onChange={(e) => setForm({ ...form, employment_type: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
              <div>
                <label className="text-[10px] text-slate-500 block mb-0.5">Joining Date</label>
                <input type="date" value={form.joining_date} onChange={(e) => setForm({ ...form, joining_date: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-0.5">Probation End Date</label>
                <input type="date" value={form.probation_end_date} onChange={(e) => setForm({ ...form, probation_end_date: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
              </div>
              <input placeholder="Reporting Manager" value={form.reporting_manager} onChange={(e) => setForm({ ...form, reporting_manager: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
              <input placeholder="Work Location" value={form.work_location} onChange={(e) => setForm({ ...form, work_location: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
              <input placeholder="Salary / Compensation (Restricted)" value={form.salary_compensation} onChange={(e) => setForm({ ...form, salary_compensation: e.target.value })} className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
              <input placeholder="Emergency Contact Name" value={form.emergency_contact_name} onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
              <input placeholder="Emergency Contact Phone" value={form.emergency_contact_phone} onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">Cancel</button>
              <button type="submit" disabled={busy} className="glass-btn-primary px-4 py-2 rounded-lg text-xs font-semibold">{busy ? 'Saving…' : 'Save Employee'}</button>
            </div>
          </form>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl glass-panel rounded-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">{selected.full_name}</h2>
                <p className="text-slate-500 font-mono">{selected.employee_code} · {selected.email}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close employee details" title="Close" className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"><X size={16} /></button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60">
              <div><span className="text-slate-400 block">Department</span><span className="font-medium">{selected.department}</span></div>
              <div><span className="text-slate-400 block">Designation</span><span className="font-medium">{selected.designation || '—'}</span></div>
              <div><span className="text-slate-400 block">Status</span><span className="font-semibold text-brand-600">{selected.employment_status}</span></div>
              <div><span className="text-slate-400 block">Joining Date</span><span>{selected.joining_date ? String(selected.joining_date).slice(0, 10) : 'TBD'}</span></div>
              <div><span className="text-slate-400 block">Probation</span><span>{selected.probation_status} {selected.probation_end_date ? `(ends ${String(selected.probation_end_date).slice(0, 10)})` : ''}</span></div>
              <div><span className="text-slate-400 block">Compensation</span><span className="font-mono">{selected.salary_compensation || '—'}</span></div>
            </div>
            <div className="flex flex-wrap gap-2">
              {!selected.onboarding_id && (
                <button type="button" onClick={() => startOnboarding(selected.id)} className="px-3 py-1.5 rounded-lg bg-brand-600 text-white font-semibold flex items-center gap-1 cursor-pointer">
                  <Rocket size={13} /> Start Onboarding
                </button>
              )}
              {selected.probation_status === 'In Progress' && (
                <button
                  type="button"
                  onClick={async () => {
                    await api.updateEmployee(selected.id, { probation_status: 'Completed', employment_status: 'Confirmed' });
                    addToast('Probation Completed', `${selected.full_name} confirmed.`, 'success');
                    setSelected(null);
                    await load();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 size={13} /> Confirm Probation
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await api.archiveEmployee(selected.id);
                  addToast('Archived', `${selected.full_name} archived.`, 'info');
                  setSelected(null);
                  await load();
                }}
                className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 font-medium flex items-center gap-1 cursor-pointer"
              >
                <Archive size={13} /> Archive
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-semibold">Vault Documents ({selected.documents?.length || 0})</div>
                {(selected.documents || []).map((d: any) => (
                  <div key={d.id} className="flex justify-between text-[11px] py-1 border-b border-slate-100 dark:border-slate-800/60">
                    <span className="truncate">{d.title}</span>
                    <span className="text-slate-400">{d.verification_status}</span>
                  </div>
                ))}
              </div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-semibold">Employment History</div>
                {(selected.employment_history || []).map((h: any, idx: number) => (
                  <div key={idx} className="text-[11px] text-slate-600 dark:text-slate-400">
                    • {h.event} <span className="text-slate-400">({String(h.timestamp || '').slice(0, 10)})</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
