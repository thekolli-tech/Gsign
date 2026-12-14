import React, { useMemo } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  FileText,
  HelpCircle,
  MoreHorizontal,
  PenTool,
  Plus,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { AgreementStatus } from '../../types';
import { canSignAgreementStatus } from '../../utils/agreementUi';
import {
  GlassBadge,
  GlassCard,
  GlassEmptyState,
  GlassStatCard,
} from '../ui/GlassPrimitives';
import { PendingWorkPanel } from '../dashboard/PendingWorkPanel';
import { ModificationRequestsPanel } from '../dashboard/ModificationRequestsPanel';

export const DashboardView: React.FC = () => {
  const {
    agreements,
    entitlements,
    setSelectedAgreementId,
    setActiveView,
    setRecipientModalOpen,
    setSigningAgreement,
    setSigningToken,
    setNewAgreementModalOpen,
  } = useApp();

  const metrics = useMemo(() => {
    const total = agreements.length;
    const completed = agreements.filter(a => a.status === 'Completed').length;
    const pending = agreements.filter(a =>
      ['Awaiting OTP', 'Awaiting signature', 'Partially signed'].includes(a.status)
    ).length;
    const draft = agreements.filter(a => a.status === 'Draft').length;
    const other = Math.max(0, total - completed - pending - draft);
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    // Department breakdown from live agreements
    const deptCounts: Record<string, number> = {};
    for (const a of agreements) {
      const dept = a.department || 'General';
      deptCounts[dept] = (deptCounts[dept] || 0) + 1;
    }
    const departments = Object.entries(deptCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({
        name,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
      }));

    // Activity bars by category/stage (live counts)
    const rawBars = [
      { label: 'Draft', value: draft },
      { label: 'OTP', value: agreements.filter(a => a.status === 'Awaiting OTP').length },
      { label: 'Signing', value: agreements.filter(a => a.status === 'Awaiting signature').length },
      { label: 'Partial', value: agreements.filter(a => a.status === 'Partially signed').length },
      { label: 'Done', value: completed },
      { label: 'Expired', value: agreements.filter(a => a.status === 'Expired').length },
      { label: 'Declined', value: agreements.filter(a => a.status === 'Rejected' || a.status === 'Cancelled').length },
    ];
    const peakBar = Math.max(0, ...rawBars.map(b => b.value));
    const maxBar = Math.max(1, peakBar);
    const bars = rawBars.map(b => ({
      ...b,
      active: peakBar > 0 && b.value === peakBar,
    }));

    return {
      total,
      completed,
      pending,
      draft,
      other,
      completionRate,
      departments,
      bars,
      maxBar,
    };
  }, [agreements]);

  const getStatusBadge = (status: AgreementStatus) => {
    switch (status) {
      case 'Completed':
        return <GlassBadge tone="success">Completed</GlassBadge>;
      case 'Awaiting OTP':
      case 'Awaiting signature':
      case 'Partially signed':
        return <GlassBadge tone="warning">{status}</GlassBadge>;
      case 'Rejected':
        return <GlassBadge tone="danger">Rejected</GlassBadge>;
      default:
        return <GlassBadge tone="neutral">{status}</GlassBadge>;
    }
  };

  // Pastel donut ring geometry (r = 56, circumference = 2 * pi * 56 ≈ 351.86)
  const C = 351.86;
  const totalForRing = Math.max(1, metrics.total);
  const completedLen = (metrics.completed / totalForRing) * C;
  const pendingLen = (metrics.pending / totalForRing) * C;
  const draftLen = (metrics.draft / totalForRing) * C;

  const usedQuota = entitlements?.agreements_created_this_period ?? metrics.total;
  const maxQuota = entitlements?.max_agreements_per_month ?? 0;
  const quotaPct = maxQuota > 0 ? Math.min(100, Math.round((usedQuota / maxQuota) * 100)) : 28;

  return (
    <div className="space-y-5">
      <h1 className="sr-only">Workspace Dashboard</h1>
      {/* Row 1: 4 Floating Summary Metric Cards with Pastel Accent Bars */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <GlassStatCard
          label="Total Agreements"
          value={metrics.total}
          hint="All workspace documents"
          icon={<HelpCircle size={14} />}
          tone="neutral"
          accentColor="linear-gradient(90deg, #86e3ec 0%, #bae6fd 100%)"
          onClick={() => setActiveView('agreements')}
        />
        <GlassStatCard
          label="Pending Signatures"
          value={metrics.pending}
          hint="Awaiting recipient action"
          icon={<Clock size={14} />}
          tone="brand"
          accentColor="linear-gradient(90deg, #E8A8B8 0%, #C86B82 100%)"
          onClick={() => setActiveView('agreements')}
        />
        <GlassStatCard
          label="Completed"
          value={metrics.completed}
          hint="Signed & sealed PDFs"
          icon={<CheckCircle2 size={14} />}
          tone="success"
          accentColor="linear-gradient(90deg, #fde68a 0%, #fcd34d 100%)"
          onClick={() => setActiveView('documents_receipts')}
        />
        <GlassStatCard
          label="Completion Rate"
          value={`${metrics.completionRate}%`}
          hint={`${metrics.draft} in draft`}
          icon={<FileCheck2 size={14} />}
          tone="neutral"
          accentColor="linear-gradient(90deg, #fbcfe8 0%, #f9a8d4 100%)"
          onClick={() => setActiveView('reports')}
        />
      </div>

      {/* Row 2: Agreement Activity Pill Chart (Left 8 cols) + Status Donut Ring (Right 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <GlassCard className="lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-5">
            <div>
              <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                Agreements by Lifecycle Stage
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Live distribution across drafting, OTP verification, signing, and completion
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('reports')}
              aria-label="Open Reports & Analytics"
              title="Open Reports & Analytics"
              className="h-8 w-8 rounded-full glass-btn-secondary"
            >
              <ArrowUpRight size={14} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-2.5 sm:gap-4 items-end h-48 pt-4 px-1">
            {metrics.bars.map((bar) => {
              const heightPct =
                bar.value === 0
                  ? 6
                  : Math.max(18, Math.round((bar.value / metrics.maxBar) * 100));
              return (
                <div key={bar.label} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                    {bar.value}
                  </span>
                  <div className="w-full max-w-[44px] flex-1 flex items-end justify-center">
                    <div
                      className={`w-full rounded-full transition-all duration-300 ${
                        bar.value === 0
                          ? 'bg-slate-200/75 dark:bg-white/10'
                          : bar.active
                          ? 'bg-gradient-to-b from-violet-400 to-violet-300/85 shadow-sm'
                          : 'bg-violet-100/85 dark:bg-white/20 border border-violet-200/80 dark:border-white/15'
                      }`}
                      style={{ height: `${heightPct}%`, minHeight: '6px' }}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
              Status Breakdown
            </h3>
            <button
              type="button"
              onClick={() => setActiveView('agreements')}
              aria-label="View all agreements"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <MoreHorizontal size={16} />
            </button>
          </div>

          <div className="relative flex items-center justify-center my-2">
            <svg width="150" height="150" viewBox="0 0 150 150" className="-rotate-90">
              <circle
                cx="75"
                cy="75"
                r="56"
                fill="none"
                stroke="rgba(226, 232, 240, 0.5)"
                strokeWidth="18"
              />
              {metrics.total > 0 && (
                <>
                  <circle
                    cx="75"
                    cy="75"
                    r="56"
                    fill="none"
                    stroke="#98a8f8"
                    strokeWidth="18"
                    strokeLinecap="round"
                    strokeDasharray={`${completedLen} ${C}`}
                    strokeDashoffset={0}
                  />
                  <circle
                    cx="75"
                    cy="75"
                    r="56"
                    fill="none"
                    stroke="#8ce0e8"
                    strokeWidth="18"
                    strokeLinecap="round"
                    strokeDasharray={`${pendingLen} ${C}`}
                    strokeDashoffset={-completedLen}
                  />
                  <circle
                    cx="75"
                    cy="75"
                    r="56"
                    fill="none"
                    stroke="#fde68a"
                    strokeWidth="18"
                    strokeLinecap="round"
                    strokeDasharray={`${draftLen} ${C}`}
                    strokeDashoffset={-(completedLen + pendingLen)}
                  />
                </>
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {metrics.completionRate}%
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Completed
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 text-center">
            <div>
              <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="h-2 w-2 rounded-full bg-[#98a8f8]" />
                <span>Done</span>
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {metrics.completed}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="h-2 w-2 rounded-full bg-[#8ce0e8]" />
                <span>Pending</span>
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {metrics.pending}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="h-2 w-2 rounded-full bg-[#fde68a]" />
                <span>Draft</span>
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {metrics.draft}
              </div>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Row 3: Recent Agreements + By Department + Plan Quota & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <GlassCard className="lg:col-span-5 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Agreements
            </h3>
            <button
              type="button"
              onClick={() => setActiveView('agreements')}
              className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>

          {agreements.length === 0 ? (
            <GlassEmptyState
              icon={<FileText size={20} />}
              title="No agreements yet"
              description="Create your first agreement or draft one with AI."
              action={
                <button
                  type="button"
                  onClick={() => setActiveView('agreement_builder')}
                  className="glass-btn-primary px-3.5 py-1.5 rounded-xl text-xs"
                >
                  <Plus size={13} />
                  <span>New Agreement</span>
                </button>
              }
            />
          ) : (
            <div className="divide-y divide-slate-200/50 dark:divide-white/5">
              {agreements.slice(0, 4).map((ag) => (
                <div
                  key={ag.id}
                  onClick={() => {
                    setSelectedAgreementId(ag.id);
                    setActiveView('agreement_detail');
                  }}
                  className="py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-white/40 dark:hover:bg-white/[0.03] rounded-xl px-2 -mx-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {ag.recipientName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {ag.id} · {ag.templateType}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {getStatusBadge(ag.status)}
                    {canSignAgreementStatus(ag.status) && (
                      <button
                        type="button"
                        onClick={async () => {
                          setSigningAgreement(ag);
                          try {
                            const reqs = await api.getSigningRequestsForAgreement((ag as any).uuid || ag.id);
                            const activeReq = Array.isArray(reqs) ? reqs.find((r: any) => r.status === 'ACTIVE') : null;
                            const pendingRec = activeReq?.recipients?.find((r: any) => r.status !== 'SIGNED');
                            if (activeReq && pendingRec) {
                              const resent = await api.resendSigningRecipientInvite(activeReq.id, pendingRec.id);
                              if (resent?.signing_token) {
                                setSigningToken(resent.signing_token);
                              }
                            }
                          } catch {
                            // Modal will still allow selecting/issuing if token lookup fails
                          }
                          setRecipientModalOpen(true);
                        }}
                        title="Open Signing Portal"
                        aria-label={`Open Signing Portal for ${ag.id}`}
                        className="p-1.5 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400 hover:bg-violet-500/20 cursor-pointer"
                      >
                        <PenTool size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAgreementId(ag.id);
                        setActiveView('agreement_detail');
                      }}
                      aria-label={`View ${ag.id}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <Eye size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard className="lg:col-span-4 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              By Department
            </h3>
            <button
              type="button"
              onClick={() => setActiveView('reports')}
              aria-label="Department analytics"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <MoreHorizontal size={16} />
            </button>
          </div>

          {metrics.departments.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              Department distribution will appear once agreements are created.
            </p>
          ) : (
            <div className="space-y-3">
              {metrics.departments.map((dept) => (
                <div key={dept.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                      {dept.name}
                    </span>
                    <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                      {dept.pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200/60 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(8, dept.pct)}%`,
                        background: 'linear-gradient(90deg, #E8A8B8 0%, #C86B82 100%)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard className="lg:col-span-3 p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Plan Quota
              </h3>
              <button
                type="button"
                onClick={() => setActiveView('subscription')}
                className="text-[11px] font-medium text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {entitlements?.plan_name || 'Active Workspace Plan'}
            </p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
              {usedQuota}
              {maxQuota > 0 && (
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  {' '}
                  / {maxQuota} docs
                </span>
              )}
            </p>
            <div className="mt-3 h-2.5 w-full rounded-full bg-slate-200/60 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${quotaPct}%`,
                  background: 'linear-gradient(90deg, #F6D5DC 0%, #9E3F55 100%)',
                }}
              />
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
              <span>
                Extra Credits:{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {entitlements?.credits_remaining ?? 0}
                </strong>{' '}
                remaining
              </span>
              <button
                type="button"
                onClick={() => setActiveView('subscription')}
                className="text-violet-600 dark:text-violet-400 hover:underline font-medium"
              >
                Buy Credits
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={() => setActiveView('ai_assistant')}
              className="glass-ai-pill justify-center py-2 px-3 text-xs"
            >
              <Sparkles size={13} />
              <span>Draft with GSIGN AI</span>
            </button>
          </div>
        </GlassCard>
      </div>

      {/* Client Modification Requests */}
      <ModificationRequestsPanel />

      {/* Pending Work & Automated Reminders */}
      <PendingWorkPanel />
    </div>
  );
};
