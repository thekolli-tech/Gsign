import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';
import { 
  Agreement, 
  Receipt, 
  TeamMember, 
  Tenant, 
  PricingPlan, 
  BrandingSettings, 
  ThemeMode,
  UserRole,
  AgreementTemplate
} from '../types';
import { api } from '../services/api';
import { restoreAppSession, performAppLogout } from './sessionLifecycle';
import { extractSigningTokenFromLocation, resolvePopStateNavigation } from '../utils/signingRoute';

export type ActiveView = 
  | 'dashboard' 
  | 'agreements' 
  | 'agreement_builder'
  | 'agreement_detail' 
  | 'draft_reviews'
  | 'modification_requests'
  | 'public_shared_agreement'
  | 'public_draft_review'
  | 'templates' 
  | 'documents_receipts' 
  | 'invoices'
  | 'reports' 
  | 'team_roles' 
  | 'branding_domain' 
  | 'webhooks'
  | 'interview_forms'
  | 'interview_appointments'
  | 'public_interview_form'
  | 'employees'
  | 'vault'
  | 'onboarding'
  | 'public_onboarding'
  | 'operations'
  | 'notes_queries'
  | 'support_desk'
  | 'subscription' 
  | 'ai_assistant'
  | 'ai_trainer'
  | 'scan_to_agreement'
  | 'whatsapp_service'
  | 'demo_agreement'
  | 'academy'
  | 'superadmin_tenants' 
  | 'superadmin_pricing' 
  | 'superadmin_analytics'
  | 'superadmin_integrations'
  | 'superadmin_support'
  | 'superadmin_flags'
  | 'superadmin_sales_inquiries'
  | 'accept_invite'
  | 'landing'
  | 'signin'
  | 'register_company'
  | 'pricing'
  | 'contact_sales'
  | 'privacy_policy'
  | 'terms_conditions';

export interface ToastMessage {
  id: string;
  title: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

export interface SessionUser {
  userId: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
  isPlatformOwner: boolean;
  tenantId: string | null;
  tenantName: string;
  role: string | null;
}

interface AppContextType {
  theme: ThemeMode;
  toggleTheme: (e?: React.MouseEvent | { clientX?: number; clientY?: number }) => void;
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  currentUser: SessionUser | null;
  setCurrentUser: (user: SessionUser | null) => void;
  entitlements: any | null;
  refreshEntitlements: () => Promise<void>;
  refreshAgreements: () => Promise<void>;
  authLoading: boolean;
  loadLiveWorkspaceData: (session: {
    userId: string;
    email: string;
    fullName: string;
    isSuperAdmin: boolean;
    isPlatformOwner: boolean;
    tenantId: string | null;
    role: string | null;
  }) => Promise<void>;
  selectedAgreementId: string;
  setSelectedAgreementId: (id: string) => void;
  agreements: Agreement[];
  setAgreements: React.Dispatch<React.SetStateAction<Agreement[]>>;
  receipts: Receipt[];
  setReceipts: React.Dispatch<React.SetStateAction<Receipt[]>>;
  teamMembers: TeamMember[];
  setTeamMembers: React.Dispatch<React.SetStateAction<TeamMember[]>>;
  tenants: Tenant[];
  setTenants: React.Dispatch<React.SetStateAction<Tenant[]>>;
  templates: AgreementTemplate[];
  setTemplates: React.Dispatch<React.SetStateAction<AgreementTemplate[]>>;
  pricingPlans: PricingPlan[];
  setPricingPlans: React.Dispatch<React.SetStateAction<PricingPlan[]>>;
  preselectedPlan: { planId: string; billingCycle: 'monthly' | 'annual' } | null;
  setPreselectedPlan: React.Dispatch<React.SetStateAction<{ planId: string; billingCycle: 'monthly' | 'annual' } | null>>;
  branding: BrandingSettings;
  setBranding: React.Dispatch<React.SetStateAction<BrandingSettings>>;
  // Interactive signing modal state
  recipientModalOpen: boolean;
  setRecipientModalOpen: (open: boolean) => void;
  signingAgreement: Agreement | null;
  setSigningAgreement: (ag: Agreement | null) => void;
  signingToken: string | null;
  setSigningToken: (token: string | null) => void;
  // New Agreement Modal
  newAgreementModalOpen: boolean;
  setNewAgreementModalOpen: (open: boolean) => void;
  // Payment Acknowledge Modal
  acknowledgeModalOpen: boolean;
  setAcknowledgeModalOpen: (open: boolean) => void;
  // 3D effects enabled
  enable3D: boolean;
  setEnable3D: (val: boolean) => void;
  // Toasts
  toasts: ToastMessage[];
  addToast: (title: string, message: string, type?: ToastMessage['type']) => void;
  removeToast: (id: string) => void;
  // Helpers
  logout: () => Promise<void>;
  acknowledgePayment: (receiptId: string, ref: string, mode?: 'UPI' | 'Bank transfer' | 'Credit Card') => Promise<Receipt | null>;
  completeSigning: (agreementId: string, signatureData: string) => Promise<void>;
  createAgreement: (data: Partial<Agreement> & { initialStatus?: 'Draft' | 'Awaiting OTP' | 'Awaiting signature' }) => Promise<Agreement | null>;
  transitionAgreementStatus: (agreementId: string, status: Agreement['status'], reason?: string) => Promise<void>;
  deleteDraftAgreement: (agreementId: string) => Promise<void>;
}

const initialBranding: BrandingSettings = {
  logoText: 'GSIGN',
  logoUrl: '/gsign_logo.png',
  brandColor: '#9E3F55',
  emailDisplayName: 'GSIGN HR',
  customDomain: 'sign.gsign.in',
  dnsVerified: false,
  hidePoweredBy: false,
};

const PUBLIC_VIEW_PATHS: Partial<Record<ActiveView, string>> = {
  landing: '/',
  signin: '/signin',
  register_company: '/register',
  pricing: '/pricing',
  contact_sales: '/contact',
  privacy_policy: '/privacy',
  terms_conditions: '/terms',
};

const PUBLIC_VIEWS = new Set<ActiveView>([
  'landing',
  'signin',
  'register_company',
  'pricing',
  'contact_sales',
  'privacy_policy',
  'terms_conditions',
  'accept_invite',
  'public_interview_form',
  'public_onboarding',
  'public_shared_agreement',
  'public_draft_review',
]);

function getViewFromPath(pathname: string): ActiveView | null {
  const path = pathname.toLowerCase();
  if (path.startsWith('/apply/')) return 'public_interview_form';
  if (path === '/signin' || path === '/login') return 'signin';
  if (path === '/register') return 'register_company';
  if (path === '/pricing') return 'pricing';
  if (path === '/contact' || path === '/contact-sales') return 'contact_sales';
  if (path === '/privacy' || path === '/legal/privacy') return 'privacy_policy';
  if (path === '/terms' || path === '/legal' || path.startsWith('/legal/')) return 'terms_conditions';
  return null;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('gsign_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return 'light';
  });

  const [activeView, setActiveViewState] = useState<ActiveView>(() => {
    try {
      const pathView = getViewFromPath(window.location.pathname);
      if (pathView) return pathView;
    } catch {
      // ignore window access errors
    }
    const saved = sessionStorage.getItem('gsign_active_view') as ActiveView | null;
    if (
      saved &&
      ['signin', 'register_company', 'pricing', 'contact_sales', 'privacy_policy', 'terms_conditions'].includes(saved)
    ) {
      return saved;
    }
    return 'signin';
  });
  const [currentRole, setCurrentRole] = useState<UserRole>('company_admin');
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const activeViewRef = useRef<ActiveView>(activeView);
  const isAuthenticatedRef = useRef<boolean>(false);

  useEffect(() => {
    isAuthenticatedRef.current = Boolean(currentUser);
  }, [currentUser]);

  const syncHistory = useCallback((view: ActiveView, mode: 'push' | 'replace') => {
    if (typeof window === 'undefined' || !window.history) return;
    try {
      const pathname = window.location.pathname.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const isLegalView = view === 'privacy_policy' || view === 'terms_conditions';
      const preserveCurrentUrl =
        pathname.startsWith('/apply/') ||
        pathname.startsWith('/sign/') ||
        (isLegalView && pathname.startsWith('/legal')) ||
        params.has('token') ||
        params.has('verify_token') ||
        params.has('invite_token') ||
        params.has('shared_agreement') ||
        params.has('draft_review') ||
        params.has('onboarding_token') ||
        params.has('invoice_share');
      const nextUrl = preserveCurrentUrl
        ? `${window.location.pathname}${window.location.search}`
        : (PUBLIC_VIEW_PATHS[view] ?? '/');
      if (mode === 'push') {
        window.history.pushState({ gsignView: view }, '', nextUrl);
      } else {
        window.history.replaceState({ gsignView: view }, '', nextUrl);
      }
    } catch {
      // ignore history API errors
    }
  }, []);

  const [entitlements, setEntitlements] = useState<any | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [selectedAgreementId, setSelectedAgreementId] = useState<string>('');
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [templates, setTemplates] = useState<AgreementTemplate[]>([]);
  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>([]);
  const [preselectedPlan, setPreselectedPlan] = useState<{ planId: string; billingCycle: 'monthly' | 'annual' } | null>(null);

  const setActiveView = useCallback((view: ActiveView) => {
    sessionStorage.setItem('gsign_active_view', view);
    if (activeViewRef.current !== view) {
      syncHistory(view, 'push');
    }
    activeViewRef.current = view;
    setActiveViewState(view);
  }, [syncHistory]);

  const replaceActiveView = useCallback((view: ActiveView) => {
    sessionStorage.setItem('gsign_active_view', view);
    syncHistory(view, 'replace');
    activeViewRef.current = view;
    setActiveViewState(view);
  }, [syncHistory]);

  useEffect(() => {
    syncHistory(activeViewRef.current, 'replace');
    const handlePopState = (event: PopStateEvent) => {
      const resolved = resolvePopStateNavigation<ActiveView>({
        stateView: event.state?.gsignView as ActiveView | undefined,
        pathname: window.location.pathname,
        search: window.location.search,
        isAuthenticated: isAuthenticatedRef.current,
        isPublicView: (view) => PUBLIC_VIEWS.has(view),
        getViewFromPath,
        defaultAuthenticatedView: 'dashboard',
        defaultPublicView: 'signin',
        blockedAuthenticatedViews: ['signin', 'register_company', 'accept_invite'],
      });

      if (resolved.shouldReplaceHistory) {
        syncHistory(resolved.activeView, 'replace');
      }

      sessionStorage.setItem('gsign_active_view', resolved.activeView);
      activeViewRef.current = resolved.activeView;
      setActiveViewState(resolved.activeView);
      setSigningToken(resolved.signingToken);
      setRecipientModalOpen(resolved.recipientModalOpen);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [syncHistory]);
  const [branding, setBranding] = useState<BrandingSettings>(initialBranding);
  const [recipientModalOpen, setRecipientModalOpen] = useState(false);
  const [signingAgreement, setSigningAgreement] = useState<Agreement | null>(null);
  const [signingToken, setSigningToken] = useState<string | null>(() => {
    try {
      return extractSigningTokenFromLocation(window.location.pathname, window.location.search);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (signingToken) {
      setRecipientModalOpen(true);
    }
  }, [signingToken]);
  const [newAgreementModalOpen, setNewAgreementModalOpen] = useState(false);
  const [acknowledgeModalOpen, setAcknowledgeModalOpen] = useState(false);
  const [enable3D, setEnable3D] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    localStorage.setItem('gsign_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // Apply custom brand color as CSS custom property
  useEffect(() => {
    document.documentElement.style.setProperty('--brand-custom-color', branding.brandColor);
  }, [branding.brandColor]);

  const loadLiveWorkspaceData = useCallback(async (session: {
    userId: string;
    email: string;
    fullName: string;
    isSuperAdmin: boolean;
    isPlatformOwner: boolean;
    tenantId: string | null;
    role: string | null;
  }) => {
    setAgreements([]);
    setReceipts([]);
    setTeamMembers([]);
    setTenants([]);
    setTemplates([]);
    setSelectedAgreementId('');

    const isAdminRoot = Boolean(session.isPlatformOwner || session.isSuperAdmin || session.role === 'PLATFORM_OWNER');
    const tenantName = isAdminRoot
      ? 'Genemax IT Solution'
      : ((session as any).tenantName || 'Company Workspace');

    setCurrentUser({
      ...session,
      tenantName,
    });

    if (isAdminRoot) {
      setCurrentRole(session.isPlatformOwner || session.role === 'PLATFORM_OWNER' ? 'platform_owner' : 'super_admin');
      setEntitlements({ is_platform_owner: true, exempt_from_quotas: true, can_access_paid_services: true, is_expired: false });
      const [liveTenants, liveTemplates, tenantInfo] = await Promise.all([
        api.getAllTenants().catch(() => []),
        api.getTemplates().catch(() => []),
        api.getCurrentTenant().catch(() => null),
      ]);
      if (tenantInfo?.name) {
        setCurrentUser(prev => prev ? { ...prev, tenantName: tenantInfo.name } : null);
      }
      if (Array.isArray(liveTemplates)) {
        setTemplates(liveTemplates);
      }
      setTenants(
        liveTenants.map((t: any) => ({
          id: t.id,
          company: t.name,
          plan: (t.plan_name?.replace(' Plan', '') || 'Starter') as Tenant['plan'],
          status: t.status === 'Active' ? 'Active' : 'Payment failed',
          docsThisMonth: 0,
          domain: t.slug || '—',
          adminEmail: t.contact_email || '—',
        }))
      );
      setTeamMembers([]);
      setReceipts([]);
      setAgreements([]);
    } else {
      setCurrentRole(session.role === 'Company Admin' ? 'company_admin' : 'company_staff');
      setTenants([]);
      const [tenantInfo, liveUsers, liveInvoices, liveReceipts, liveAgreements, liveTemplates, liveEntitlements] = await Promise.all([
        api.getCurrentTenant().catch(() => null),
        api.getUsers().catch(() => []),
        api.getInvoices().catch(() => []),
        api.getPaymentReceipts().catch(() => []),
        api.getAgreements().catch(() => []),
        api.getTemplates().catch(() => []),
        api.getSubscriptionEntitlements().catch(() => null),
      ]);
      if (tenantInfo?.name) {
        setCurrentUser(prev => prev ? { ...prev, tenantName: tenantInfo.name } : null);
      }
      if (liveEntitlements) {
        setEntitlements(liveEntitlements);
      }
      if (Array.isArray(liveTemplates)) {
        setTemplates(liveTemplates);
      }
      if (Array.isArray(liveAgreements)) {
        setAgreements(liveAgreements);
        if (liveAgreements.length > 0) {
          setSelectedAgreementId(prev => prev || liveAgreements[0].id);
        }
      }
      setTeamMembers(
        liveUsers.map((u: any) => ({
          id: u.id,
          name: u.full_name,
          email: u.email,
          role: (u.role_name || 'Member') as TeamMember['role'],
          department: u.department || 'General',
          status: (u.membership_status === 'Active' && u.is_active ? 'Active' : 'Deactivated') as TeamMember['status'],
          joinedAt: u.joined_at ? new Date(u.joined_at).toLocaleDateString() : '—',
        }))
      );
      const invoiceReceipts: Receipt[] = liveInvoices.map((inv: any) => ({
        id: inv.invoice_number || inv.id,
        agreementId: inv.id,
        payer: tenantName,
        amount: Number(inv.total_amount || inv.amount || 0),
        amountInWords: `INR ${Number(inv.total_amount || inv.amount || 0).toLocaleString('en-IN')} only`,
        mode: 'Credit Card',
        status: inv.status === 'PAID' ? 'Issued' : 'Payment not confirmed',
        date: inv.created_at ? new Date(inv.created_at).toLocaleDateString() : '—',
        txRef: inv.invoice_number || inv.id,
        purpose: 'GSIGN Subscription',
        acknowledgedBy: 'Platform Billing',
      }));
      setReceipts([...(Array.isArray(liveReceipts) ? liveReceipts : []), ...invoiceReceipts]);
    }

    const livePlans = await api.getSubscriptionPlans().catch(() => []);
    if (Array.isArray(livePlans) && livePlans.length > 0) {
      setPricingPlans(
        livePlans.map((p: any) => ({
          id: p.id,
          name: p.name.replace(' Plan', '') as PricingPlan['name'],
          priceMonthly: Number(p.monthly_price) === 0 ? 'Custom' : Number(p.monthly_price),
          documentsLimit: p.max_agreements_per_month === -1 ? 'Unlimited' : Number(p.max_agreements_per_month),
          usersLimit: p.max_users === -1 ? 'Unlimited' : Number(p.max_users),
          overageRule: p.slug === 'enterprise' ? 'Custom SLA' : 'Standard overage',
        }))
      );
    }

    if (session?.tenantId) {
      const savedBranding = await api.getTenantBranding().catch(() => null);
      if (savedBranding && typeof savedBranding === 'object') {
        setBranding({
          ...initialBranding,
          ...savedBranding,
          logoUrl: savedBranding.logoUrl === undefined ? initialBranding.logoUrl : savedBranding.logoUrl,
        });
      } else {
        setBranding(initialBranding);
      }
    } else {
      setBranding(initialBranding);
    }
  }, []);

  const refreshEntitlements = useCallback(async () => {
    try {
      const ent = await api.getSubscriptionEntitlements();
      setEntitlements(ent || null);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const refreshAgreements = useCallback(async () => {
    try {
      const agRes = await api.getAgreements();
      if (Array.isArray(agRes)) {
        setAgreements(agRes);
      }
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const clearWorkspaceState = useCallback(() => {
    setCurrentUser(null);
    setEntitlements(null);
    setAgreements([]);
    setReceipts([]);
    setTeamMembers([]);
    setTenants([]);
    setTemplates([]);
    setSelectedAgreementId('');
    setBranding(initialBranding);
  }, []);

  // Restore active session on page refresh (or open invitation/verification if ?invite_token= or ?verify_token= is present)
  useEffect(() => {
    let mounted = true;
    if (window.location.pathname.toLowerCase().startsWith('/apply/')) {
      setActiveViewState('public_interview_form');
      setAuthLoading(false);
      return () => {
        mounted = false;
      };
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get('onboarding_token')) {
      setActiveViewState('public_onboarding');
      setAuthLoading(false);
      return () => {
        mounted = false;
      };
    }
    if (params.get('shared_agreement')) {
      setActiveViewState('public_shared_agreement');
      setAuthLoading(false);
      return () => {
        mounted = false;
      };
    }
    if (params.get('draft_review')) {
      setActiveViewState('public_draft_review');
      setAuthLoading(false);
      return () => {
        mounted = false;
      };
    }
    const verifyToken = params.get('verify_token');
    if (verifyToken) {
      setActiveView('register_company');
      setAuthLoading(false);
      return () => {
        mounted = false;
      };
    }
    const inviteToken = params.get('invite_token');
    void restoreAppSession({
      inviteToken,
      getMe: () => api.getMe(),
      loadLiveWorkspaceData,
      clearWorkspaceState,
      getSavedActiveView: () => sessionStorage.getItem('gsign_active_view') as ActiveView | null,
      setActiveView: replaceActiveView,
      setAuthLoading,
      isMounted: () => mounted,
    });
    return () => {
      mounted = false;
    };
  }, [clearWorkspaceState, loadLiveWorkspaceData, replaceActiveView, setActiveView]);

  const sessionExpiryHandledRef = useRef(false);
  useEffect(() => {
    if (currentUser) {
      sessionExpiryHandledRef.current = false;
    }
  }, [currentUser]);

  useEffect(() => {
    const onSessionExpired = () => {
      if (!isAuthenticatedRef.current || sessionExpiryHandledRef.current) return;
      sessionExpiryHandledRef.current = true;
      sessionStorage.removeItem('gsign_active_view');
      clearWorkspaceState();
      replaceActiveView('signin');
      addToast(
        'Session Expired',
        'Your session expired or was revoked. Please sign in again.',
        'warning',
      );
    };
    window.addEventListener('gsign:session-expired', onSessionExpired);
    return () => window.removeEventListener('gsign:session-expired', onSessionExpired);
  }, [clearWorkspaceState, replaceActiveView]);

  const toggleTheme = (e?: React.MouseEvent | { clientX?: number; clientY?: number }) => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    const applyNextTheme = () => {
      localStorage.setItem('gsign_theme', next);
      document.documentElement.classList.toggle('dark', next === 'dark');
      setTheme(next);
      addToast('Theme Switched', `Switched to ${next} mode`, 'info');
    };

    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (typeof doc.startViewTransition !== 'function' || reducedMotion) {
      applyNextTheme();
      return;
    }

    const x =
      typeof e?.clientX === 'number' && e.clientX > 0
        ? e.clientX
        : typeof window !== 'undefined'
          ? window.innerWidth * 0.92
          : 0;
    const y =
      typeof e?.clientY === 'number' && e.clientY > 0
        ? e.clientY
        : 32;

    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        applyNextTheme();
      });
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 680,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      })
      .catch(() => {});
  };

  const addToast = (title: string, message: string, type: ToastMessage['type'] = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev, { id, title, message, type }]);
    setTimeout(() => {
      removeToast(id);
    }, 4000);
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const logout = useCallback(async () => {
    await performAppLogout({
      apiLogout: () => api.logout(),
      removeSavedActiveView: () => sessionStorage.removeItem('gsign_active_view'),
      clearWorkspaceState,
      resetUiState: (defaultBranding) => {
        setCurrentRole('company_admin');
        setSigningAgreement(null);
        setSigningToken(null);
        setRecipientModalOpen(false);
        setNewAgreementModalOpen(false);
        setAcknowledgeModalOpen(false);
        setBranding(defaultBranding);
      },
      initialBranding,
      setActiveView: replaceActiveView,
    });
  }, [clearWorkspaceState, replaceActiveView]);

  const acknowledgePayment = async (
    receiptId: string,
    ref: string,
    mode: 'UPI' | 'Bank transfer' | 'Credit Card' = 'UPI',
  ): Promise<Receipt | null> => {
    try {
      const updated: Receipt = await api.acknowledgePaymentReceipt(receiptId, {
        payment_mode: mode,
        tx_reference: ref,
      });
      setReceipts(prev => prev.map(r => (r.id === receiptId || r.uuid === receiptId ? updated : r)));
      addToast('Payment Acknowledged', `Official receipt ${updated.id} issued.`, 'success');
      return updated;
    } catch (err: any) {
      addToast('Acknowledgement Failed', err.message || 'Could not acknowledge payment.', 'error');
      return null;
    }
  };

  const completeSigning = async (agreementId: string, _signatureData: string) => {
    addToast(
      'Signing Verification Required',
      `Agreement ${agreementId} can only be marked Completed via the verified Signing Module.`,
      'info'
    );
  };

  const createAgreement = async (
    data: Partial<Agreement> & { initialStatus?: 'Draft' | 'Awaiting OTP' | 'Awaiting signature' }
  ): Promise<Agreement | null> => {
    try {
      const created = await api.createAgreement({
        recipient_name: data.recipientName || 'Signatory',
        recipient_email: data.recipientEmail || '',
        recipient_phone: data.recipientPhone || '',
        template_type: data.templateType || 'Offer Letter',
        department: data.department || 'HR',
        fee_amount: Number(data.feeAmount || 0),
        period: data.period || '12 months',
        content:
          data.content ||
          `Agreement for ${data.recipientName || 'Signatory'} (${data.period || '12 months'}).`,
        sign_method: data.signMethod || 'basic_drawn',
        initial_status: data.initialStatus,
        fields: data.fields,
        offer_details: data.offerDetails ?? data.offer_details,
        defer_signing_request: (data as any).defer_signing_request,
      });
      const enriched = data.fields && !created.fields ? { ...created, fields: data.fields } : created;
      setAgreements(prev => [enriched, ...prev]);
      setSelectedAgreementId(enriched.id);
      addToast(
        created.status === 'Draft' ? 'Draft Saved' : 'Agreement Sent',
        `${created.id} (${created.status}) saved to database.`,
        'success'
      );
      return created;
    } catch (err: any) {
      addToast('Agreement Error', err.message || 'Failed to create agreement.', 'error');
      return null;
    }
  };

  const transitionAgreementStatus = async (
    agreementId: string,
    status: Agreement['status'],
    reason?: string
  ) => {
    try {
      const updated = await api.transitionAgreement(agreementId, { status, reason });
      setAgreements(prev => prev.map(ag => (ag.id === agreementId ? updated : ag)));
      addToast('Status Updated', `${agreementId} transitioned to ${status}.`, 'success');
    } catch (err: any) {
      addToast('Transition Blocked', err.message || 'Invalid status transition.', 'error');
    }
  };

  const deleteDraftAgreement = async (agreementId: string) => {
    try {
      await api.deleteDraftAgreement(agreementId);
      setAgreements(prev => {
        const next = prev.filter(ag => ag.id !== agreementId);
        if (selectedAgreementId === agreementId) {
          setSelectedAgreementId(next[0]?.id || '');
        }
        return next;
      });
      addToast('Draft Deleted', `${agreementId} permanently removed.`, 'info');
    } catch (err: any) {
      addToast('Delete Failed', err.message || 'Could not delete draft.', 'error');
    }
  };

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        activeView,
        setActiveView,
        currentRole,
        setCurrentRole,
        currentUser,
        setCurrentUser,
        authLoading,
        loadLiveWorkspaceData,
        selectedAgreementId,
        setSelectedAgreementId,
        agreements,
        setAgreements,
        receipts,
        setReceipts,
        teamMembers,
        setTeamMembers,
        tenants,
        setTenants,
        templates,
        setTemplates,
        pricingPlans,
        setPricingPlans,
        preselectedPlan,
        setPreselectedPlan,
        branding,
        setBranding,
        recipientModalOpen,
        setRecipientModalOpen,
        signingAgreement,
        setSigningAgreement,
        signingToken,
        setSigningToken,
        newAgreementModalOpen,
        setNewAgreementModalOpen,
        acknowledgeModalOpen,
        setAcknowledgeModalOpen,
        enable3D,
        setEnable3D,
        toasts,
        addToast,
        removeToast,
        logout,
        acknowledgePayment,
        completeSigning,
        createAgreement,
        transitionAgreementStatus,
        deleteDraftAgreement,
        entitlements,
        refreshEntitlements,
        refreshAgreements
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
};
