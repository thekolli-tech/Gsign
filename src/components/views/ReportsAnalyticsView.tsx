import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Search,
  AlertTriangle,
  Users,
  Coins,
  IndianRupee,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

type ReportTab = 'agreements' | 'recipients' | 'team' | 'usage' | 'payments' | 'audit';
type Granularity = 'daily' | 'weekly' | 'monthly';

const REPORT_TABS: Array<{ id: ReportTab; label: string }> = [
  { id: 'agreements', label: 'Agreement Status' },
  { id: 'recipients', label: 'Recipient Activity' },
  { id: 'team', label: 'Team Performance' },
  { id: 'usage', label: 'Document Usage' },
  { id: 'payments', label: 'Subscriptions & Payments' },
  { id: 'audit', label: 'Audit & Signing Activity' },
];

export const ReportsAnalyticsView: React.FC = () => {
  const { addToast, currentRole } = useApp();
  const isPlatformOwner = currentRole === 'platform_owner' || currentRole === 'super_admin';

  const [reportType, setReportType] = useState<ReportTab>('agreements');
  const [granularity, setGranularity] = useState<Granularity>('monthly');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [teamMemberId, setTeamMemberId] = useState('');
  const [search, setSearch] = useState('');

  const [dashboard, setDashboard] = useState<any | null>(null);
  const [advanced, setAdvanced] = useState<{ columns: string[]; rows: any[] }>({
    columns: [],
    rows: [],
  });
  const [platformReport, setPlatformReport] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const filters = {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        status: statusFilter,
        teamMemberId: teamMemberId || undefined,
        search: search || undefined,
      };
      if (isPlatformOwner) {
        const plat = await api.getPlatformReports({
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
        });
        setPlatformReport(plat);
      } else {
        const [dashRes, advRes] = await Promise.all([
          api.getReportsDashboard({ ...filters, granularity }),
          api.getAdvancedReport({ ...filters, reportType }),
        ]);
        setDashboard(dashRes);
        setAdvanced({
          columns: Array.isArray(advRes?.columns) ? advRes.columns : [],
          rows: Array.isArray(advRes?.rows) ? advRes.rows : [],
        });
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  }, [isPlatformOwner, fromDate, toDate, statusFilter, teamMemberId, search, granularity, reportType]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const applyPresetDays = (days: number) => {
    const end = new Date();
    const start = new Date(Date.now() - days * 86400 * 1000);
    setFromDate(start.toISOString().slice(0, 10));
    setToDate(end.toISOString().slice(0, 10));
  };

  const handleExport = async (format: 'csv' | 'xlsx' | 'pdf') => {
    setExporting(format);
    try {
      await api.downloadReportExport(format, {
        reportType,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        status: statusFilter,
        teamMemberId: teamMemberId || undefined,
        search: search || undefined,
      });
      addToast('Export Complete', `Downloaded ${format.toUpperCase()} report.`, 'success');
    } catch (err: any) {
      addToast('Export Failed', err?.message || `Unable to export ${format.toUpperCase()}.`, 'error');
    } finally {
      setExporting(null);
    }
  };

  const summary = dashboard?.summary || {};
  const trends: Array<{ period: string; created: number; completed: number; rejected: number }> =
    Array.isArray(dashboard?.trends) ? dashboard.trends : [];
  const maxTrend = Math.max(1, ...trends.map((t) => Number(t.created || 0)));

  return (
    <div className="space-y-6">
      {/* Header & Export Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 size={20} className="text-violet-600 dark:text-violet-400" />
            <span>Reports &amp; Analytics</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isPlatformOwner
              ? 'Platform-wide multi-tenant usage, subscriptions, credits, and revenue analytics.'
              : 'Real-time agreement throughput, turnaround velocity, quota usage, and exportable reports.'}
          </p>
        </div>

        {!isPlatformOwner && (
          <div className="flex flex-wrap items-center gap-2 text-xs print:hidden">
            <button
              type="button"
              disabled={Boolean(exporting)}
              onClick={() => handleExport('pdf')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 hover:bg-slate-50 font-medium flex items-center gap-1.5"
            >
              <FileText size={13} className="text-rose-600" />
              <span>{exporting === 'pdf' ? 'Exporting...' : 'PDF'}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(exporting)}
              onClick={() => handleExport('xlsx')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 hover:bg-slate-50 font-medium flex items-center gap-1.5"
            >
              <FileSpreadsheet size={13} className="text-emerald-600" />
              <span>{exporting === 'xlsx' ? 'Exporting...' : 'Excel (.xlsx)'}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(exporting)}
              onClick={() => handleExport('csv')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 hover:bg-slate-50 font-medium flex items-center gap-1.5"
            >
              <Download size={13} className="text-violet-600" />
              <span>{exporting === 'csv' ? 'Exporting...' : 'CSV'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 hover:bg-slate-50 font-medium flex items-center gap-1.5"
            >
              <Printer size={13} />
              <span>Print</span>
            </button>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center gap-2.5 text-xs print:hidden">
        <div className="flex items-center gap-1">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => applyPresetDays(d)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 hover:bg-violet-50 font-medium"
            >
              Last {d}d
            </button>
          ))}
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
              className="px-2 py-1.5 text-slate-500 hover:text-slate-800"
            >
              Clear Dates
            </button>
          )}
        </div>

        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900"
        />

        {!isPlatformOwner && (
          <>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900"
            >
              <option value="All">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Awaiting OTP">Awaiting OTP</option>
              <option value="Awaiting signature">Awaiting signature</option>
              <option value="Partially signed">Partially signed</option>
              <option value="Completed">Completed</option>
              <option value="Rejected">Rejected</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Expired">Expired</option>
            </select>

            <select
              value={teamMemberId}
              onChange={(e) => setTeamMemberId(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900"
            >
              <option value="">All Team Members</option>
              {(dashboard?.team_activity || []).map((m: any) => (
                <option key={m.id} value={m.id}>
                  {m.full_name}
                </option>
              ))}
            </select>

            <div className="relative flex-1 min-w-[180px]">
              <Search size={13} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search agreement #, recipient, template..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900"
              />
            </div>
          </>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* PLATFORM OWNER ANALYTICS VIEW */}
      {isPlatformOwner && platformReport && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="glass-panel rounded-2xl p-5">
              <div className="text-slate-500">Registered Companies</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                {platformReport.tenants?.total_tenants ?? 0}
              </div>
              <div className="text-[11px] text-emerald-600 mt-1">
                {platformReport.tenants?.active_tenants ?? 0} active
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <div className="text-slate-500">Subscriptions</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                {platformReport.subscriptions?.active_subscriptions ?? 0}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {platformReport.subscriptions?.expired_subscriptions ?? 0} expired
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <div className="text-slate-500">Live Revenue</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                ₹{Number(platformReport.revenue?.live_revenue_inr || 0).toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {platformReport.revenue?.live_payment_count ?? 0} verified payments
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <div className="text-slate-500">Credits Sold / Remaining</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                {platformReport.credits?.credits_purchased ?? 0}
              </div>
              <div className="text-[11px] text-violet-600 mt-1">
                {platformReport.credits?.credits_consumed ?? 0} used · {platformReport.credits?.credits_remaining ?? 0} remaining
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Tenant-Wise Usage Summary
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[11px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 pr-3">Company</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Agreements Created</th>
                    <th className="py-2 pr-3">Completed</th>
                    <th className="py-2">Credits Remaining</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(platformReport.tenant_summaries || []).map((t: any) => (
                    <tr key={t.id}>
                      <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">{t.name}</td>
                      <td className="py-2 pr-3">{t.status}</td>
                      <td className="py-2 pr-3">{t.agreements_created}</td>
                      <td className="py-2 pr-3">{t.agreements_completed}</td>
                      <td className="py-2">{t.credits_remaining}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TENANT DASHBOARD & ADVANCED REPORTS */}
      {!isPlatformOwner && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="glass-panel rounded-2xl p-5 space-y-1">
              <div className="flex items-center justify-between text-slate-500">
                <span>Total Agreements</span>
                <BarChart3 size={14} className="text-violet-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">
                {summary.total_created ?? 0}
              </div>
              <div className="text-[11px] text-slate-500">
                {summary.sent_count ?? 0} sent · {summary.viewed_count ?? 0} viewed
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-1">
              <div className="flex items-center justify-between text-slate-500">
                <span>Completion Rate</span>
                <CheckCircle2 size={14} className="text-emerald-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">
                {summary.completion_rate_pct ?? 0}%
              </div>
              <div className="text-[11px] text-slate-500">
                {summary.completed_count ?? 0} completed · {summary.signed_count ?? 0} recipient signatures
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-1">
              <div className="flex items-center justify-between text-slate-500">
                <span>Avg Completion Time</span>
                <Clock size={14} className="text-violet-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">
                {summary.avg_completion_hours ? `${summary.avg_completion_hours}h` : '—'}
              </div>
              <div className="text-[11px] text-slate-500">
                {summary.pending_count ?? 0} pending · {summary.overdue_count ?? 0} overdue
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-1">
              <div className="flex items-center justify-between text-slate-500">
                <span>Credits &amp; Plan Quota</span>
                <Coins size={14} className="text-violet-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">
                {dashboard?.credits?.credits_remaining ?? 0} credits
              </div>
              <div className="text-[11px] text-slate-500">
                Plan: {dashboard?.usage?.agreements_created ?? 0} /{' '}
                {dashboard?.usage?.max_agreements_per_month === -1
                  ? 'Unlimited'
                  : (dashboard?.usage?.max_agreements_per_month ?? 0)}
              </div>
            </div>
          </div>

          {/* Trends & Secondary Metrics */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Agreement Trends
                </h3>
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px]">
                  {(['daily', 'weekly', 'monthly'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGranularity(g)}
                      className={`px-2.5 py-1 rounded-lg capitalize font-medium ${
                        granularity === g
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {trends.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No agreement trend data for the selected filters.
                </div>
              ) : (
                <div className="grid grid-cols-6 sm:grid-cols-10 gap-2 items-end h-44 pt-4">
                  {trends.slice(-10).map((t) => {
                    const pct = Math.max(10, Math.round((Number(t.created || 0) / maxTrend) * 100));
                    return (
                      <div key={t.period} className="flex flex-col items-center gap-1.5 h-full justify-end">
                        <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                          {t.created}
                        </span>
                        <div className="w-full max-w-[32px] flex-1 flex items-end justify-center">
                          <div
                            className="w-full rounded-full bg-gradient-to-b from-violet-400 to-violet-400"
                            style={{ height: `${pct}%` }}
                            title={`${t.period}: ${t.created} created, ${t.completed} completed`}
                          />
                        </div>
                        <span className="text-[9px] text-slate-400 truncate max-w-full">
                          {t.period.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-4 glass-panel rounded-2xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Users size={14} className="text-violet-500" />
                <span>Team &amp; Billing Snapshot</span>
              </h3>
              <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <IndianRupee size={13} /> Verified Payments
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  ₹{Number(dashboard?.payments?.total_paid_inr || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">
                  Top Team Creators
                </div>
                {(dashboard?.team_activity || []).slice(0, 4).map((m: any) => (
                  <div key={m.id} className="flex items-center justify-between py-1">
                    <span className="truncate text-slate-700 dark:text-slate-300">{m.full_name}</span>
                    <span className="font-mono text-slate-500">
                      {m.agreements_completed}/{m.agreements_created}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Advanced Reports Tabs & Data Table */}
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3">
              {REPORT_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReportType(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                    reportType === t.id
                      ? 'bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[11px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    {advanced.columns.map((col) => (
                      <th key={col} className="py-2 pr-3 font-semibold">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loading ? (
                    <tr>
                      <td colSpan={Math.max(1, advanced.columns.length)} className="py-8 text-center text-slate-400">
                        Loading report data...
                      </td>
                    </tr>
                  ) : advanced.rows.length === 0 ? (
                    <tr>
                      <td colSpan={Math.max(1, advanced.columns.length)} className="py-8 text-center text-slate-400">
                        No records match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    advanced.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                        {advanced.columns.map((col) => (
                          <td key={col} className="py-2 pr-3 text-slate-700 dark:text-slate-300">
                            {String(row[col] ?? '—')}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
