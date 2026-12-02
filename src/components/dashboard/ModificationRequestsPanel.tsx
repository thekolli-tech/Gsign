import React, { useEffect, useState } from 'react';
import { FileEdit } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export const ModificationRequestsPanel: React.FC = () => {
  const { setSelectedAgreementId, setActiveView } = useApp();
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rows = await api.getPendingModificationRequests();
        if (active) setRequests(rows);
      } catch {
        if (active) setRequests([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  return (
    <div className="glass-panel rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileEdit size={16} className="text-brand-600" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Client Modification Requests
          </h3>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
          {pendingCount} pending
        </span>
      </div>

      {loading ? (
        <p className="text-xs text-slate-500">Loading modification requests...</p>
      ) : requests.length === 0 ? (
        <p className="text-xs text-slate-500">No client modification requests yet.</p>
      ) : (
        <div className="divide-y divide-slate-200/60 dark:divide-slate-800">
          {requests.slice(0, 6).map((req) => (
            <button
              key={req.id}
              type="button"
              onClick={() => {
                setSelectedAgreementId(req.agreement_id);
                setActiveView('agreement_detail');
              }}
              className="w-full py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 px-2 rounded-lg transition-colors"
            >
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {req.agreement_number} · {req.field_or_section}
                </div>
                <div className="text-[11px] text-slate-500">
                  Requested by {req.requester_name}: &ldquo;{req.requested_value}&rdquo;
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 self-start sm:self-center">
                {req.status}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
