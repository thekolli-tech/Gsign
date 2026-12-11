import React, { useState } from 'react';
import {
  Search,
  Download,
  Plus,
  Eye,
  PenTool,
  FileText,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { Agreement, AgreementStatus } from '../../types';
import { canSignAgreementStatus } from '../../utils/agreementUi';
import { GlassBadge, GlassCard, GlassEmptyState, GlassPageHeader } from '../ui/GlassPrimitives';

export const AgreementsView: React.FC = () => {
  const { 
    agreements, 
    setSelectedAgreementId, 
    setActiveView, 
    setNewAgreementModalOpen,
    setRecipientModalOpen,
    setSigningAgreement,
    setSigningToken,
    refreshAgreements,
    addToast
  } = useApp();

  const [refreshing, setRefreshing] = useState(false);
  const [openingSignId, setOpeningSignId] = useState<string | null>(null);

  const handleOpenSign = async (ag: Agreement) => {
    const agUuid = (ag as any).uuid || ag.id;
    setOpeningSignId(ag.id);
    try {
      const existing = await api.getSigningRequestsForAgreement(agUuid).catch(() => ({ requests: [], recipients: [] }));
      const activeReq = Array.isArray(existing?.requests)
        ? existing.requests.find((r: any) => r.status === 'ACTIVE')
        : null;
      const pendingRec = activeReq && Array.isArray(existing?.recipients)
        ? existing.recipients.find(
            (rec: any) =>
              rec.signing_request_id === activeReq.id &&
              ['PENDING', 'VIEWED', 'OTP_VERIFIED', 'EXPIRED'].includes(String(rec.status || '').toUpperCase()),
          )
        : null;

      let token: string | null = null;
      if (activeReq && pendingRec) {
        const resent = await api.resendSigningRecipientInvite(activeReq.id, pendingRec.id);
        token = resent?.recipient?.signing_token || null;
      } else {
        const created = await api.createSigningRequest({
          agreement_id: agUuid,
          sequential: true,
          recipients: [
            {
              name: ag.recipientName,
              email: ag.recipientEmail,
              signing_order: 1,
              is_required: true,
              sign_method: ag.signMethod || 'basic_drawn',
              recipient_role: 'SIGNER',
            },
          ],
        });
        token = created?.recipients?.[0]?.signing_token || null;
      }

      if (!token) {
        addToast('Signing Link Unavailable', 'Could not open signing portal for this agreement.', 'error');
        return;
      }
      setSigningAgreement(ag);
      setSigningToken(token);
      setRecipientModalOpen(true);
    } catch (err: any) {
      addToast('Signing Error', err?.message || 'Unable to open signing portal.', 'error');
    } finally {
      setOpeningSignId(null);
    }
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [deptFilter, setDeptFilter] = useState<string>('All');

  const filteredAgreements = agreements.filter(ag => {
    const matchesSearch = 
      ag.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ag.recipientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ag.templateType.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === 'All' || ag.status === statusFilter;
    const matchesType = typeFilter === 'All' || ag.templateType === typeFilter;
    const matchesDept = deptFilter === 'All' || ag.department === deptFilter;

    return matchesSearch && matchesStatus && matchesType && matchesDept;
  });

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

  const handleExportCSV = () => {
    const csvContent = 
      "data:text/csv;charset=utf-8," + 
      ["Number,Party,Type,Status,Department,FeeAmount,Period,DocumentHash"]
        .concat(filteredAgreements.map(a => `${a.id},"${a.recipientName}","${a.templateType}",${a.status},${a.department},${a.feeAmount},"${a.period}",${a.documentHash}`))
        .join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `GSIGN_Agreements_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    addToast('Export Complete', 'Agreements exported as CSV.', 'success');
  };

  return (
    <div className="space-y-6">
      <GlassPageHeader
        title="Agreements"
        subtitle="All agreements across departments with real-time signing status"
        icon={<FileText size={20} />}
        badge={<GlassBadge tone="brand">{filteredAgreements.length} shown</GlassBadge>}
        actions={
          <>
            <button
              type="button"
              onClick={async () => {
                if (refreshing) return;
                setRefreshing(true);
                try {
                  await refreshAgreements();
                  addToast('Refreshed', 'Agreements list updated.', 'success');
                } finally {
                  setRefreshing(false);
                }
              }}
              disabled={refreshing}
              title="Refresh agreements"
              aria-label="Refresh agreements"
              className="glass-btn-secondary px-3 py-2 rounded-xl text-xs"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
            <button
              onClick={handleExportCSV}
              className="glass-btn-secondary px-3.5 py-2 rounded-xl text-xs"
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>
            <button
              onClick={() => setActiveView('agreement_builder')}
              className="glass-btn-secondary px-3.5 py-2 rounded-xl text-xs"
            >
              <Plus size={13} />
              <span>Dynamic Builder</span>
            </button>
            <button
              onClick={() => setActiveView('agreement_builder')}
              className="glass-btn-primary px-4 py-2 rounded-xl text-xs"
            >
              <Plus size={14} />
              <span>New agreement</span>
            </button>
          </>
        }
      />

      {/* Filter Toolbar */}
      <GlassCard className="p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="w-full sm:flex-1 sm:min-w-[200px] relative">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search number, party"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="glass-input !pl-9 !py-2 !text-xs"
          />
        </div>

        <div className="grid grid-cols-3 sm:flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            aria-label="Filter agreements by status"
            className="glass-input !w-full sm:!w-auto !py-2 !px-2 sm:!px-3 !text-[11px] sm:!text-xs cursor-pointer"
          >
            <option value="All">Status: All</option>
            <option value="Completed">Completed</option>
            <option value="Awaiting OTP">Awaiting OTP</option>
            <option value="Awaiting signature">Awaiting signature</option>
            <option value="Expired">Expired</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value)}
            aria-label="Filter agreements by document type"
            className="glass-input !w-full sm:!w-auto !py-2 !px-2 sm:!px-3 !text-[11px] sm:!text-xs cursor-pointer"
          >
            <option value="All">Type: All</option>
            <option value="Offer Letter">Offer Letter</option>
            <option value="NDA">NDA</option>
            <option value="Vendor Agreement">Vendor Agreement</option>
            <option value="Franchise Agreement">Franchise Agreement</option>
            <option value="Service Contract">Service Contract</option>
          </select>

          <select
            value={deptFilter}
            onChange={e => setDeptFilter(e.target.value)}
            aria-label="Filter agreements by department"
            className="glass-input !w-full sm:!w-auto !py-2 !px-2 sm:!px-3 !text-[11px] sm:!text-xs cursor-pointer"
          >
            <option value="All">Department: All</option>
            <option value="HR">HR</option>
            <option value="Legal">Legal</option>
            <option value="Ops">Ops</option>
            <option value="Sales">Sales</option>
          </select>
        </div>
      </GlassCard>

      {/* Agreements Table */}
      <GlassCard className="overflow-hidden">
        {filteredAgreements.length === 0 ? (
          <div className="p-6">
            <GlassEmptyState
              icon={<FileText size={22} />}
              title={agreements.length === 0 ? 'No agreements found yet' : 'No matching agreements'}
              description={
                agreements.length === 0
                  ? 'Create your first agreement using New agreement.'
                  : 'Try adjusting your search query or status, type, and department filters.'
              }
              action={
                agreements.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setActiveView('agreement_builder')}
                    className="glass-btn-primary px-4 py-2 rounded-xl text-xs"
                  >
                    <Plus size={14} />
                    <span>New agreement</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('All');
                      setTypeFilter('All');
                      setDeptFilter('All');
                    }}
                    className="glass-btn-secondary px-4 py-2 rounded-xl text-xs"
                  >
                    Clear Filters
                  </button>
                )
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/60 dark:border-white/10 text-slate-500 dark:text-slate-400 text-[11px] font-semibold bg-slate-50/50 dark:bg-white/[0.02]">
                  <th className="py-3 px-6">Number</th>
                  <th className="py-3 px-6">Party</th>
                  <th className="py-3 px-6">Type</th>
                  <th className="py-3 px-6">Status</th>
                  <th className="py-3 px-6">Department</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/5 font-normal">
                {filteredAgreements.map(ag => (
                  <tr
                    key={ag.id}
                    onClick={() => {
                      setSelectedAgreementId(ag.id);
                      setActiveView('agreement_detail');
                    }}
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
                    <td className="py-3.5 px-6 text-slate-600 dark:text-slate-300">
                      {ag.department}
                    </td>
                    <td className="py-3.5 px-6 text-right" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        {canSignAgreementStatus(ag.status) && (
                          <button
                            type="button"
                            disabled={openingSignId === ag.id}
                            onClick={() => void handleOpenSign(ag)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-brand-500/10 text-brand-700 dark:text-brand-300 hover:bg-brand-500/20 border border-brand-500/20 flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <PenTool size={11} />
                            {openingSignId === ag.id ? 'Opening...' : 'Sign'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAgreementId(ag.id);
                            setActiveView('agreement_detail');
                          }}
                          aria-label={`View details for ${ag.id}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-white/10 transition-colors cursor-pointer"
                          title="View Details"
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
