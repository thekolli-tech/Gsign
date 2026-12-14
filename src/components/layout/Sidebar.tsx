import React from 'react';
import { 
  LayoutDashboard, 
  FileText, 
  Layers, 
  Receipt, 
  BarChart3, 
  Users, 
  Palette, 
  CreditCard,
  Building2,
  BadgePercent,
  LineChart,
  Plug,
  ShieldAlert,
  ToggleLeft,
  Inbox,
  ShieldCheck,
  LogOut,
  X,
  Sparkles,
  Brain,
  FileScan,
  MessageSquare,
  GraduationCap,
  PanelLeftClose,
  PanelLeftOpen,
  Webhook,
  QrCode,
  Calendar,
  FileCheck2,
  FileEdit,
  Settings,
  BookOpen,
  LifeBuoy,
  Briefcase,
  FolderLock,
  Rocket,
  Activity,
  MessageSquarePlus,
  ChevronDown,
  ChevronRight,
  Plus,
  Sun,
  Moon
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SecuritySettingsModal } from '../modals/SecuritySettingsModal';
import { ThemeLogo } from '../shared/ThemeLogo';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen = false, onClose }) => {
  const { 
    activeView, 
    setActiveView, 
    currentRole,
    currentUser,
    logout,
    theme,
    toggleTheme,
    branding, 
    agreements,
    setNewAgreementModalOpen,
    setRecipientModalOpen,
    setSigningAgreement,
    addToast
  } = useApp();
  const [collapsed, setCollapsed] = React.useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = React.useState(false);
  const [securityModalOpen, setSecurityModalOpen] = React.useState(false);

  const isPlatformOwner = currentRole === 'platform_owner';
  const isSuperAdmin = currentRole === 'super_admin' || isPlatformOwner;

  // Pending count for badge
  const pendingCount = agreements.filter(a => a.status === 'Awaiting signature' || a.status === 'Awaiting OTP').length;

  interface NavItem {
    id: string;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    onClick?: () => void;
  }

  interface NavGroup {
    id: string;
    label: string;
    icon: React.ReactNode;
    activeMatches?: string[];
    items: NavItem[];
  }

  const tenantNavGroups: NavGroup[] = [
    {
      id: 'agreements_group',
      label: 'Agreements',
      icon: <FileText size={17} />,
      activeMatches: ['agreement_detail'],
      items: [
        { id: 'agreements', label: 'All Agreements', icon: <FileText size={15} />, badge: pendingCount, onClick: () => setActiveView('agreements') },
        { id: 'agreement_builder', label: 'Agreement Builder', icon: <Plus size={15} />, onClick: () => setActiveView('agreement_builder') },
        { id: 'templates', label: 'Templates', icon: <Layers size={15} />, onClick: () => setActiveView('templates') },
        { id: 'draft_reviews', label: 'Draft Reviews', icon: <FileCheck2 size={15} />, onClick: () => setActiveView('draft_reviews') },
        { id: 'modification_requests', label: 'Client Modification Requests', icon: <FileEdit size={15} />, onClick: () => setActiveView('modification_requests') },
        { id: 'documents_receipts', label: 'Documents & Receipts', icon: <Receipt size={15} />, onClick: () => setActiveView('documents_receipts') },
      ],
    },
    {
      id: 'human_resources_group',
      label: 'Human Resources',
      icon: <Users size={17} />,
      items: [
        { id: 'interview_forms', label: 'Interview Forms', icon: <QrCode size={15} />, onClick: () => setActiveView('interview_forms') },
        { id: 'interview_appointments', label: 'Interview Appointments', icon: <Calendar size={15} />, onClick: () => setActiveView('interview_appointments') },
        { id: 'employees', label: 'Employees', icon: <Briefcase size={15} />, onClick: () => setActiveView('employees') },
        { id: 'onboarding', label: 'Employee Onboarding', icon: <Rocket size={15} />, onClick: () => setActiveView('onboarding') },
        { id: 'vault', label: 'Document Vault', icon: <FolderLock size={15} />, onClick: () => setActiveView('vault') },
        { id: 'team_roles', label: 'Team & Roles', icon: <ShieldCheck size={15} />, onClick: () => setActiveView('team_roles') },
      ],
    },
    {
      id: 'operations_group',
      label: 'Operations',
      icon: <Activity size={17} />,
      items: [
        { id: 'operations', label: 'Operations Dashboard', icon: <Activity size={15} />, onClick: () => setActiveView('operations') },
        { id: 'notes_queries', label: 'Internal Notes', icon: <MessageSquarePlus size={15} />, onClick: () => setActiveView('notes_queries') },
        { id: 'support_desk', label: 'Support Desk', icon: <LifeBuoy size={15} />, onClick: () => setActiveView('support_desk') },
      ],
    },
    {
      id: 'ai_automation_group',
      label: 'AI & Automation',
      icon: <Sparkles size={17} />,
      items: [
        { id: 'ai_assistant', label: 'AI Assistant', icon: <Sparkles size={15} />, onClick: () => setActiveView('ai_assistant') },
        { id: 'ai_trainer', label: 'AI Trainer', icon: <Brain size={15} />, onClick: () => setActiveView('ai_trainer') },
        { id: 'scan_to_agreement', label: 'Scan to Agreement', icon: <FileScan size={15} />, onClick: () => setActiveView('scan_to_agreement') },
        { id: 'whatsapp_service', label: 'WhatsApp Service', icon: <MessageSquare size={15} />, onClick: () => setActiveView('whatsapp_service') },
      ],
    },
    {
      id: 'integrations_group',
      label: 'Integrations',
      icon: <Plug size={17} />,
      items: [
        { id: 'webhooks', label: 'Webhooks', icon: <Webhook size={15} />, onClick: () => setActiveView('webhooks') },
      ],
    },
    {
      id: 'analytics_group',
      label: 'Analytics & Reports',
      icon: <BarChart3 size={17} />,
      items: [
        { id: 'reports', label: 'Reports', icon: <BarChart3 size={15} />, onClick: () => setActiveView('reports') },
        { id: 'invoices', label: 'Invoices & GST', icon: <Receipt size={15} />, onClick: () => setActiveView('invoices') },
      ],
    },
    {
      id: 'settings_group',
      label: 'Settings',
      icon: <Settings size={17} />,
      items: [
        { id: 'branding_domain', label: 'Branding & Domain', icon: <Palette size={15} />, onClick: () => setActiveView('branding_domain') },
        { id: 'subscription', label: 'Subscription & Billing', icon: <CreditCard size={15} />, onClick: () => setActiveView('subscription') },
      ],
    },
    {
      id: 'resources_group',
      label: 'Resources',
      icon: <BookOpen size={17} />,
      items: [
        { id: 'academy', label: 'GSIGN Academy', icon: <GraduationCap size={15} />, onClick: () => setActiveView('academy') },
        { id: 'demo_agreement', label: 'Demo Sandbox', icon: <ShieldAlert size={15} />, onClick: () => setActiveView('demo_agreement') },
      ],
    },
  ];

  const isGroupActive = (group: NavGroup) =>
    group.items.some((it) => it.id === activeView) ||
    Boolean(group.activeMatches?.includes(activeView));

  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>(() => {
    let saved: Record<string, boolean> = {};
    try {
      const raw = sessionStorage.getItem('gsign_sidebar_groups');
      if (raw) saved = JSON.parse(raw);
    } catch {
      saved = {};
    }
    const next: Record<string, boolean> = { ...saved };
    for (const g of tenantNavGroups) {
      if (g.items.some((it) => it.id === activeView) || g.activeMatches?.includes(activeView)) {
        next[g.id] = true;
      }
    }
    return next;
  });

  React.useEffect(() => {
    const activeGroup = tenantNavGroups.find(
      (g) => g.items.some((it) => it.id === activeView) || g.activeMatches?.includes(activeView),
    );
    if (activeGroup) {
      setOpenGroups((prev) => {
        if (prev[activeGroup.id]) return prev;
        const updated = { ...prev, [activeGroup.id]: true };
        try {
          sessionStorage.setItem('gsign_sidebar_groups', JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
    }
  }, [activeView]);

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => {
      const updated = { ...prev, [groupId]: !prev[groupId] };
      try {
        sessionStorage.setItem('gsign_sidebar_groups', JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const superAdminNavItems: NavItem[] = [
    { id: 'superadmin_tenants', label: 'Tenants', icon: <Building2 size={17} />, onClick: () => setActiveView('superadmin_tenants') },
    { id: 'templates', label: 'Templates', icon: <Layers size={17} />, onClick: () => setActiveView('templates') },
    { id: 'superadmin_pricing', label: 'Plans & Pricing', icon: <BadgePercent size={17} />, onClick: () => setActiveView('superadmin_pricing') },
    { id: 'superadmin_analytics', label: 'Usage Analytics', icon: <LineChart size={17} />, onClick: () => setActiveView('superadmin_analytics') },
    { 
      id: 'superadmin_integrations', 
      label: 'Integrations', 
      icon: <Plug size={17} />, 
      onClick: () => setActiveView('superadmin_integrations') 
    },
    { 
      id: 'superadmin_support', 
      label: 'Support Access', 
      icon: <ShieldAlert size={17} />, 
      onClick: () => setActiveView('superadmin_support') 
    },
    { 
      id: 'superadmin_flags', 
      label: 'Feature Flags', 
      icon: <ToggleLeft size={17} />, 
      onClick: () => setActiveView('superadmin_flags') 
    },
    {
      id: 'superadmin_sales_inquiries',
      label: 'Sales Inquiries',
      icon: <Inbox size={17} />,
      onClick: () => setActiveView('superadmin_sales_inquiries')
    },
    {
      id: 'support_desk',
      label: 'Support Desk',
      icon: <LifeBuoy size={17} />,
      onClick: () => setActiveView('support_desk')
    },
  ];

  const handleLaunchSignatoryDemo = () => {
    const target = agreements.find(a => a.status === 'Awaiting OTP') || agreements[1] || agreements[0];
    setSigningAgreement(target);
    setRecipientModalOpen(true);
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/35 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-3 left-3 z-40 flex-shrink-0 glass-panel-elevated lg:glass-panel rounded-[24px] text-slate-600 dark:text-slate-300 flex flex-col justify-between h-[calc(100vh-1.5rem)] lg:h-[calc(100vh-5rem)] lg:sticky lg:top-5 select-none transition-all duration-200 ${
          collapsed ? 'w-64 lg:w-[78px]' : 'w-64 lg:w-60'
        } ${
          isOpen ? 'translate-x-0' : '-translate-x-[115%] lg:translate-x-0'
        }`}
      >
      <div className="flex flex-col flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        {/* Brand Header */}
        <div className="px-4 py-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveView(isSuperAdmin ? 'superadmin_tenants' : 'dashboard');
              onClose?.();
            }}
            className="flex items-center focus:outline-none group text-left min-w-0"
            title="Go to Dashboard"
          >
            <div className="rounded-xl transition-colors">
              <ThemeLogo
                customLogoUrl={branding.logoUrl}
                alt="GSign"
                className={`${collapsed ? 'h-7 w-7 object-left object-cover' : 'h-8 w-auto max-w-[150px] object-contain'} transition-opacity group-hover:opacity-90`}
              />
            </div>
          </button>
          <div className="flex items-center gap-1">
            {isSuperAdmin && !collapsed && (
              <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded-md bg-brand-500/10 text-brand-700 dark:text-brand-300 border border-brand-500/20">
                Root
              </span>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Primary Action: New Agreement */}
        {!isSuperAdmin && (
          <div className="px-2.5 pt-1 pb-1">
            <button
              type="button"
              onClick={() => {
                setActiveView('agreement_builder');
                onClose?.();
              }}
              title="New agreement"
              className={`w-full glass-btn-primary ${collapsed ? 'px-2 justify-center' : 'px-3.5 justify-center'} py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer`}
            >
              <Plus size={15} strokeWidth={2.2} />
              {!collapsed && <span>New agreement</span>}
            </button>
          </div>
        )}

        {/* Navigation Menu */}
        <nav aria-label="Workspace navigation" className="p-2.5 space-y-1 mt-1">
          {isSuperAdmin ? (
            superAdminNavItems.map(item => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  id={item.id}
                  title={collapsed ? item.label : undefined}
                  onClick={() => {
                    item.onClick?.();
                    onClose?.();
                  }}
                  className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'justify-between px-3.5'} py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                    isActive
                      ? 'glass-nav-active'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/55 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className={isActive ? 'text-violet-600 dark:text-violet-400' : 'text-slate-400 dark:text-slate-500'}>
                      {item.icon}
                    </span>
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </div>
                </button>
              );
            })
          ) : (
            <>
              {/* Standalone Dashboard Item (No Dropdown) */}
              <button
                type="button"
                id="dashboard"
                title={collapsed ? 'Dashboard' : undefined}
                onClick={() => {
                  setActiveView('dashboard');
                  onClose?.();
                }}
                className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'justify-between px-3.5'} py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  activeView === 'dashboard'
                    ? 'glass-nav-active'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/55 dark:hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={activeView === 'dashboard' ? 'text-violet-600 dark:text-violet-400' : 'text-slate-400 dark:text-slate-500'}>
                    <LayoutDashboard size={17} />
                  </span>
                  {!collapsed && <span className="truncate">Dashboard</span>}
                </div>
              </button>

              {/* Department-Based Expandable Categories */}
              {tenantNavGroups.map((group) => {
                const groupOpen = Boolean(openGroups[group.id]);
                const groupActive = isGroupActive(group);
                return (
                  <div key={group.id} className="pt-0.5">
                    {!collapsed ? (
                      <button
                        type="button"
                        aria-expanded={groupOpen}
                        onClick={() => toggleGroup(group.id)}
                        className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          groupActive
                            ? 'text-violet-700 dark:text-violet-300 bg-violet-500/8'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/55 dark:hover:bg-white/5'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span className={groupActive ? 'text-violet-600 dark:text-violet-400' : 'text-slate-400 dark:text-slate-500'}>
                            {group.icon}
                          </span>
                          <span className="truncate">{group.label}</span>
                        </span>
                        {groupOpen ? (
                          <ChevronDown size={14} className="shrink-0 text-slate-400" />
                        ) : (
                          <ChevronRight size={14} className="shrink-0 text-slate-400" />
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        title={group.label}
                        aria-expanded={groupOpen}
                        onClick={() => toggleGroup(group.id)}
                        className={`w-full flex justify-center px-2 py-2 rounded-xl transition-colors cursor-pointer ${
                          groupActive
                            ? 'text-violet-600 dark:text-violet-400 bg-violet-500/10'
                            : 'text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/55 dark:hover:bg-white/5'
                        }`}
                      >
                        {group.icon}
                      </button>
                    )}

                    {groupOpen && (
                      <div className={collapsed ? 'mt-0.5 space-y-0.5' : 'mt-0.5 ml-4 pl-2 border-l border-violet-200/70 dark:border-violet-800/50 space-y-0.5'}>
                        {group.items.map((item) => {
                          const isActive = activeView === item.id;
                          return (
                            <button
                              key={item.id}
                              id={item.id}
                              type="button"
                              title={collapsed ? item.label : undefined}
                              onClick={() => {
                                item.onClick?.();
                                onClose?.();
                              }}
                              className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'justify-between px-3'} py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                                isActive
                                  ? 'glass-nav-active'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/55 dark:hover:bg-white/5'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={`shrink-0 ${isActive ? 'text-violet-600 dark:text-violet-400' : 'text-slate-400 dark:text-slate-500'}`}>
                                  {item.icon}
                                </span>
                                {!collapsed && <span className="truncate">{item.label}</span>}
                              </div>

                              {!collapsed && item.badge !== undefined && item.badge > 0 && (
                                <span className="ml-1.5 shrink-0 px-1.5 py-0.5 text-[10px] rounded-full font-semibold bg-violet-500/15 text-violet-700 dark:text-violet-300">
                                  {item.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </nav>
      </div>

      {/* User Profile & Theme Footer */}
      <div className="relative p-3 border-t border-slate-200/60 dark:border-white/10 transition-colors space-y-2">
        <button
          id="theme-toggle"
          data-testid="theme-toggle"
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle Light/Dark Theme"
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode (Ctrl+J)`}
          className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2 rounded-xl glass-btn-secondary text-xs font-medium cursor-pointer`}
        >
          <span className="flex items-center gap-2">
            {theme === 'dark' ? (
              <Sun size={14} className="text-amber-400" />
            ) : (
              <Moon size={14} className="text-slate-600" />
            )}
            {!collapsed && <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>}
          </span>
          {!collapsed && (
            <span className="text-[10px] text-slate-400">Ctrl+J</span>
          )}
        </button>
        {profileMenuOpen && (
          <div className="absolute bottom-full left-3 right-3 mb-2 p-2 rounded-2xl glass-panel-elevated border border-slate-200/80 dark:border-slate-700/70 shadow-lg space-y-1 z-50 text-xs">
            <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800">
              <div className="font-semibold text-slate-900 dark:text-white truncate">
                {isPlatformOwner ? 'Genemax IT Solution' : (currentUser?.fullName || 'Workspace User')}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {currentUser?.email || (isPlatformOwner ? 'genemaxitsolution@gmail.com' : '')}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false);
                setSecurityModalOpen(true);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-medium cursor-pointer"
            >
              <ShieldCheck size={13} className="text-violet-500" />
              <span>Security: MFA &amp; Passkeys</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                setProfileMenuOpen(false);
                await logout();
                addToast('Signed Out', 'Your session has been ended.', 'info');
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-medium cursor-pointer"
            >
              <LogOut size={13} />
              <span>Sign out</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setProfileMenuOpen((o) => !o)}
          title="Profile & Account"
          className={`w-full text-left flex items-center ${collapsed ? 'justify-center' : 'gap-2.5'} px-2.5 py-2 rounded-xl glass-surface-subtle hover:bg-white/80 dark:hover:bg-slate-800/80 transition-colors cursor-pointer`}
        >
          <div className="w-7 h-7 rounded-lg bg-gradient-to-b from-brand-500 to-brand-600 flex items-center justify-center text-white font-bold text-[10px] flex-shrink-0">
            {isPlatformOwner ? 'GM' : (currentUser?.fullName?.slice(0, 2).toUpperCase() || 'GS')}
          </div>
          {!collapsed && (
            <>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                  {isPlatformOwner
                    ? 'Genemax IT Solution'
                    : (currentUser?.fullName || 'Workspace User')}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {currentUser?.email || (isPlatformOwner ? 'genemaxitsolution@gmail.com' : '')}
                </p>
              </div>
              <ShieldCheck size={14} className="text-emerald-500 dark:text-emerald-400 flex-shrink-0" />
            </>
          )}
        </button>

        {/* Powered By Genemax Sign */}
        {!collapsed && !branding.hidePoweredBy && (
          <div className="mt-2 text-center">
            <span className="text-[10px] text-slate-500 dark:text-slate-500">
              Powered by <strong className="text-slate-700 dark:text-slate-400 font-medium">Genemax Sign</strong>
            </span>
          </div>
        )}
      </div>
      </aside>
      <SecuritySettingsModal open={securityModalOpen} onClose={() => setSecurityModalOpen(false)} />
    </>
  );
};
