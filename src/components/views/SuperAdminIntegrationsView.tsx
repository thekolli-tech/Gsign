import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, RefreshCw, Plug, Globe, ShieldOff } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

interface IntegrationItem {
  id: string;
  name: string;
  category: string;
  connected: boolean;
  status: string;
  details: string;
}

export const SuperAdminIntegrationsView: React.FC = () => {
  const { addToast } = useApp();
  const [items, setItems] = useState<IntegrationItem[]>([]);
  const [domains, setDomains] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [disablingId, setDisablingId] = useState<string | null>(null);

  const loadIntegrations = async () => {
    setLoading(true);
    try {
      const [data, domainList] = await Promise.all([
        api.getPlatformIntegrations(),
        api.listAdminCustomDomains().catch(() => []),
      ]);
      setItems(data);
      setDomains(Array.isArray(domainList) ? domainList : []);
    } catch (err: any) {
      addToast('Load Failed', err.message || 'Could not load integration status.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIntegrations();
  }, []);

  const handleDisableDomain = async (domainItem: any) => {
    const reason = window.prompt(
      `Enter reason for disabling ${domainItem.domain}:`,
      'Disabled by Platform Owner for configuration or policy review',
    );
    if (reason === null) return;
    setDisablingId(domainItem.id);
    try {
      await api.disableAdminCustomDomain(domainItem.id, reason);
      addToast('Domain Disabled', `${domainItem.domain} has been disabled.`, 'info');
      await loadIntegrations();
    } catch (err: any) {
      addToast('Disable Failed', err.message || 'Could not disable domain.', 'error');
    } finally {
      setDisablingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Platform Integrations &amp; Custom Domains
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live status of core infrastructure, eSign gateways, and tenant white-label custom domains
          </p>
        </div>
        <button
          type="button"
          onClick={loadIntegrations}
          disabled={loading}
          className="px-3.5 py-2 rounded-lg text-xs font-medium glass-panel text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>Refresh Status</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item) => (
          <div
            key={item.id}
            className="p-5 rounded-2xl glass-panel flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
                  <Plug size={15} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {item.name}
                  </h3>
                  <p className="text-[11px] text-slate-400">{item.category}</p>
                </div>
              </div>
              {item.connected ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
                  <CheckCircle2 size={11} />
                  {item.status}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                  <AlertCircle size={11} />
                  {item.status}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {item.details}
            </p>
          </div>
        ))}
      </div>

      {/* Platform Owner Custom Domains Administration */}
      <div className="p-5 rounded-2xl glass-panel space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Globe size={16} className="text-violet-500" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Tenant Custom Domains ({domains.length})
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Review domain verification, SSL status, configuration errors, and disable non-compliant domains
              </p>
            </div>
          </div>
        </div>

        {domains.length === 0 ? (
          <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-500">
            No tenant custom domains registered yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3">Domain</th>
                  <th className="py-2 pr-3">Tenant</th>
                  <th className="py-2 pr-3">Ownership / DNS</th>
                  <th className="py-2 pr-3">SSL</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Last Error / Note</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {domains.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2.5 pr-3 font-mono font-medium text-slate-900 dark:text-white">
                      {d.domain}
                      {d.is_default && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] bg-violet-500/15 text-violet-600 dark:text-violet-300">
                          Default
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300">
                      {d.tenant_name || d.tenant_id}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={d.ownership_verified ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                        TXT: {d.ownership_verified ? 'Verified' : 'Pending'}
                      </span>
                      {' · '}
                      <span className={d.dns_configured ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}>
                        DNS: {d.dns_configured ? 'OK' : 'Pending'}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 capitalize text-slate-700 dark:text-slate-300">
                      {d.ssl_status}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                          d.status === 'active'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : d.status === 'disabled'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {d.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 max-w-[260px] truncate text-[11px] text-slate-500" title={d.last_error || ''}>
                      {d.last_error || '—'}
                    </td>
                    <td className="py-2.5 text-right">
                      {d.status !== 'disabled' ? (
                        <button
                          type="button"
                          onClick={() => handleDisableDomain(d)}
                          disabled={disablingId === d.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800/70 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-medium cursor-pointer"
                        >
                          <ShieldOff size={12} />
                          <span>{disablingId === d.id ? 'Disabling...' : 'Disable'}</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">Disabled</span>
                      )}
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
