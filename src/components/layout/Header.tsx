import React, { useState, useEffect } from 'react';
import { 
  Search, 
  Command,
  FileCheck2,
  Menu,
  Sparkles
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface HeaderProps {
  onOpenMenu?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenMenu }) => {
  const { 
    theme, 
    toggleTheme, 
    activeView, 
    branding,
    agreements,
    setSelectedAgreementId,
    setActiveView,
    currentRole,
    currentUser
  } = useApp();

  const isRootAdmin = currentRole === 'platform_owner' || currentRole === 'super_admin';

  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);

  // Keyboard shortcut Ctrl+J for theme switch
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        toggleTheme();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleTheme]);

  const filtered = searchQuery.trim()
    ? agreements.filter(
        a =>
          a.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
          a.recipientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          a.templateType.toLowerCase().includes(searchQuery.toLowerCase()) ||
          a.status.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  const getTitle = () => {
    const tenantLabel = currentUser?.tenantName || 'Company Workspace';
    switch (activeView) {
      case 'dashboard':
        return { main: 'Dashboard', sub: tenantLabel };
      case 'agreements':
        return { main: 'Agreements', sub: 'All agreements across departments' };
      case 'agreement_detail':
        return { main: 'Agreement Details', sub: 'Audit trail and verification' };
      case 'templates':
        return { main: 'Templates', sub: 'Reusable agreement templates and clauses' };
      case 'documents_receipts':
        return { main: 'Documents & Receipts', sub: 'Receipts are issued only after confirmed payment' };
      case 'reports':
        return { main: 'Reports & Analytics', sub: 'Turnaround time, compliance & signature velocity' };
      case 'team_roles':
        return { main: 'Team & Roles', sub: 'Invite, deactivate and assign roles' };
      case 'branding_domain':
        return { main: 'Branding & Domain', sub: 'Your customers see your brand, not ours' };
      case 'webhooks':
        return { main: 'Outbound Webhooks', sub: 'HMAC-SHA256 signed real-time event delivery & logs' };
      case 'subscription':
        return { main: 'Subscription', sub: 'Manage your active plan, usage quota & billing invoices' };
      case 'superadmin_tenants':
        return { main: 'Tenants', sub: 'Genemax IT Solution · All customer companies' };
      case 'superadmin_pricing':
        return { main: 'Plans & Pricing', sub: 'Genemax IT Solution · Change prices, limits and add-ons without code' };
      case 'superadmin_analytics':
        return { main: 'Usage Analytics', sub: 'Genemax IT Solution · Global document throughput & signature volumes' };
      case 'superadmin_integrations':
        return { main: 'Integrations', sub: 'Genemax IT Solution · Live infrastructure & eSign gateway status' };
      case 'superadmin_support':
        return { main: 'Support Access', sub: 'Genemax IT Solution · Audit-logged, time-boxed workspace support sessions' };
      case 'superadmin_flags':
        return { main: 'Feature Flags', sub: 'Genemax IT Solution · Per-tenant capability toggles persisted in PostgreSQL' };
      case 'superadmin_sales_inquiries':
        return { main: 'Sales Inquiries', sub: 'Genemax IT Solution · Enterprise sales pipeline & confidential notes' };
      default:
        return { main: 'GSIGN Hub', sub: branding.logoText };
    }
  };

  const titleInfo = getTitle();
  const firstName = currentUser?.fullName?.split(' ')[0] || 'there';

  return (
    <header className="w-full py-2 px-1 sm:px-2 flex items-center justify-between gap-2.5 sm:gap-3 transition-colors duration-200">
      {/* Mobile Menu + Welcome / View Title */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-xl glass-btn-secondary flex-shrink-0"
        >
          <Menu size={17} />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
            {activeView === 'dashboard' ? `Welcome back, ${firstName}!` : titleInfo.main}
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-normal truncate">
            {titleInfo.sub}
          </p>
        </div>
      </div>

      {/* Center Pill Search with embedded "Use AI help" + Circular Frosted Actions */}
      <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
        {!isRootAdmin && (
          <button
            type="button"
            onClick={() => setActiveView('ai_assistant')}
            className="md:hidden glass-ai-pill px-2.5 py-1.5 text-[11px] shrink-0"
          >
            <Sparkles size={11} />
            <span>AI Help</span>
          </button>
        )}
        {/* Search Pill matching reference */}
        <div className="hidden md:block relative w-64 lg:w-80">
          <div className="flex items-center glass-panel rounded-full pl-3.5 pr-1.5 py-1 text-sm focus-within:ring-2 focus-within:ring-violet-400/30 transition-all">
            <Search size={14} className="text-slate-400 mr-2 flex-shrink-0" />
            <input
              type="text"
              aria-label="Search agreements by number, party, or status"
              placeholder="Search agreements..."
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value);
                setShowSearchResults(true);
              }}
              onFocus={() => setShowSearchResults(true)}
              onKeyDown={e => {
                if (e.key === 'Escape') {
                  setShowSearchResults(false);
                }
              }}
              className="bg-transparent border-none outline-none w-full text-xs font-normal placeholder-slate-400 text-slate-900 dark:text-slate-100"
            />
            {!isRootAdmin ? (
              <button
                type="button"
                onClick={() => setActiveView('ai_assistant')}
                className="glass-ai-pill px-2.5 py-1 text-[11px] shrink-0"
              >
                <Sparkles size={11} />
                <span>Use AI help</span>
              </button>
            ) : (
              <div className="hidden sm:flex items-center text-[10px] text-slate-400 border border-slate-300/60 dark:border-slate-700/80 px-1.5 py-0.5 rounded-full font-mono mr-1">
                <Command size={10} className="mr-0.5" />K
              </div>
            )}
          </div>

          {/* Search dropdown results */}
          {showSearchResults && searchQuery.trim().length > 0 && (
            <div 
              className="absolute left-0 right-0 mt-2 glass-panel-elevated rounded-2xl overflow-hidden z-50"
              onMouseLeave={() => setShowSearchResults(false)}
            >
              <div className="px-3.5 py-2 border-b border-slate-200/60 dark:border-slate-700/60 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Matching Documents ({filtered.length})
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-200/50 dark:divide-slate-700/50">
                {filtered.length === 0 ? (
                  <div className="p-3 text-xs text-center text-slate-500">No matching agreements found.</div>
                ) : (
                  filtered.map(ag => (
                    <button
                      key={ag.id}
                      type="button"
                      onClick={() => {
                        setSelectedAgreementId(ag.id);
                        setActiveView('agreement_detail');
                        setShowSearchResults(false);
                        setSearchQuery('');
                      }}
                      className="w-full text-left px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-700/60 flex items-center justify-between transition-colors group"
                    >
                      <div>
                        <div className="text-xs font-medium text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400 flex items-center gap-1.5">
                          <FileCheck2 size={13} className="text-brand-600 dark:text-brand-400" />
                          {ag.id} · {ag.recipientName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {ag.templateType} · {ag.department}
                        </div>
                      </div>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300">
                        {ag.status}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
