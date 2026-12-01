import React from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  FileEdit,
  FileScan,
  PenTool,
  Plus,
  Send,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AgreementStatus } from '../../types';
import { canSignAgreementStatus } from '../../utils/agreementUi';
import {
  GlassBadge,
  GlassBadgeTone,
  GlassCard,
  GlassEmptyState,
  GlassStatCard,
} from '../ui/GlassPrimitives';

export const DashboardView: React.FC = () => {
  const {
    agreements,
    setSelectedAgreementId,
    setActiveView,
    setRecipientModalOpen,
    setSigningAgreement,
    setNewAgreementModalOpen,
  } = useApp();

  const statCards: Array<{
    label: string;
    count: number;
    icon: React.ReactNode;
    tone: GlassBadgeTone;
  }> = [
    { label: 'Draft', count: agreements.filter(a => a.status === 'Draft').length, icon: <FileEdit size={18} />, tone: 'neutral' },
    { label: 'Sent', count: agreements.filter(a => a.status !== 'Draft').length, icon: <Send size={18} />, tone: 'brand' },
    {
      label: 'Pending signature',
      count: agreements.filter(a =>
        ['Awaiting OTP', 'Awaiting signature', 'Partially signed', 'Finalizing'].includes(a.status)
      ).length,
      icon: <Clock size={18} />,
      tone: 'warning',
    },
    { label: 'Completed', count: agreements.filter(a => a.status === 'Completed').length, icon: <CheckCircle2 size={18} />, tone: 'success' },
    {
      label: 'Expired / Rejected',
      count: agreements.filter(a => ['Expired', 'Rejected', 'Cancelled'].includes(a.status)).length,
      icon: <XCircle size={18} />,
      tone: 'danger',
    },
  ];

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

  const handleRowClick = (agId: string) => {
    setSelectedAgreementId(agId);
    setActiveView('agreement_detail');
  };

  const handleSignDirect = (e: React.MouseEvent, ag: any) => {
    e.stopPropagation();
    setSigningAgreement(ag);
    setRecipientModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Quick Actions Strip */}
      <GlassCard className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            Workspace Overview
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Create agreements, dispatch signing requests, or draft with GSIGN AI.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setNewAgreementModalOpen(true)}
            className="glass-btn-primary px-3.5 py-2 rounded-xl text-xs"
          >
            <Plus size={14} />
            <span>New Agreement</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('ai_assistant')}
            className="glass-btn-secondary px-3.5 py-2 rounded-xl text-xs"
          >
            <Sparkles size={14} className="text-brand-600 dark:text-brand-400" />
            <span>AI Assistant</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('scan_to_agreement')}
            className="glass-btn-secondary px-3.5 py-2 rounded-xl text-xs"
          >
            <FileScan size={14} className="text-sky-600 dark:text-sky-400" />
            <span>Scan Document</span>
          </button>
        </div>
      </GlassCard>

      {/* 5 Liquid Glass KPI Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {statCards.map((card, idx) => (
          <GlassStatCard
            key={idx}
            label={card.label}
            value={card.count}
            icon={card.icon}
            tone={card.tone}
            onClick={() => setActiveView('agreements')}
          />
        ))}
      </div>

      {/* Recent Agreements Section */}
      <GlassCard className="overflow-hidden">
        <div className="px-6 py-4 flex items-center justify-between border-b border-slate-200/60 dark:border-white/10">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recent agreements
          </h3>
          <button
            onClick={() => setActiveView('agreements')}
            className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 flex items-center gap-1 cursor-pointer"
          >
            <span>View all</span>
            <ArrowUpRight size={13} />
          </button>
        </div>

        {agreements.length === 0 ? (
          <div className="p-6">
            <GlassEmptyState
              icon={<FileCheck2 size={22} />}
              title="No agreements created yet"
              description="Start from a reusable template, upload a PDF for signature overlay, or draft one with GSIGN AI."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewAgreementModalOpen(true)}
                    className="glass-btn-primary px-4 py-2 rounded-xl text-xs"
                  >
                    <Plus size={14} />
                    <span>Create First Agreement</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('templates')}
                    className="glass-btn-secondary px-4 py-2 rounded-xl text-xs"
                  >
                    Browse Templates
                  </button>
                </div>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/60 dark:border-white/10 text-slate-500 dark:text-slate-400 text-[11px] font-semibold bg-slate-50/50 dark:bg-white/[0.02]">
                  <th className="py-3 px-6">Agreement</th>
                  <th className="py-3 px-6">Recipient</th>
                  <th className="py-3 px-6">Template</th>
                  <th className="py-3 px-6">Status</th>
                  <th className="py-3 px-6">Updated</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/5 font-normal">
                {agreements.slice(0, 5).map(ag => (
                  <tr
                    key={ag.id}
                    onClick={() => handleRowClick(ag.id)}
                    className="hover:bg-white/60 dark:hover:bg-white/[0.04] transition-colors cursor-pointer group"
                  >
                    <td className="py-3.5 px-6 font-semibold text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400">
                      {ag.id}
                    </td>
                    <td className="py-3.5 px-6 text-slate-700 dark:text-slate-200">
                      {ag.recipientName}
                    </td>
                    <td className="py-3.5 px-6 text-slate-600 dark:text-slate-300">
                      {ag.templateType}
                    </td>
                    <td className="py-3.5 px-6">
                      {getStatusBadge(ag.status)}
                    </td>
                    <td className="py-3.5 px-6 text-slate-500 dark:text-slate-400 tabular-nums">
                      {ag.updatedAt}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <div className="flex items-center justify-end gap-1.5" onClick={e => e.stopPropagation()}>
                        {canSignAgreementStatus(ag.status) && (
                          <button
                            type="button"
                            onClick={e => handleSignDirect(e, ag)}
                            title="Open Signing Portal"
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-brand-500/10 text-brand-700 dark:text-brand-300 hover:bg-brand-500/20 border border-brand-500/20 flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <PenTool size={11} />
                            Sign
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRowClick(ag.id)}
                          aria-label={`View ${ag.id}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-white/10 transition-colors cursor-pointer"
                          title="View Audit & Document"
                        >
                          <Eye size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  );
};
