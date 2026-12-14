import React, { Suspense, useEffect } from 'react';
import { LifeBuoy } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { initAutoUpdateWatcher } from './utils/autoUpdate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { ToastContainer } from './components/layout/Toast';
import { ViewSkeleton } from './components/layout/ViewSkeleton';

// Core synchronous views for instant first paint
import { DashboardView } from './components/views/DashboardView';
import { SignInView } from './components/views/SignInView';

// Lazy-loaded views for ultra-fast bundle size and instant navigation
const AgreementsView = React.lazy(() => import('./components/views/AgreementsView').then(m => ({ default: m.AgreementsView })));
const DynamicAgreementBuilderView = React.lazy(() => import('./components/views/DynamicAgreementBuilderView').then(m => ({ default: m.DynamicAgreementBuilderView })));
const AgreementDetailView = React.lazy(() => import('./components/views/AgreementDetailView').then(m => ({ default: m.AgreementDetailView })));
const DraftReviewsView = React.lazy(() => import('./components/views/DraftReviewsView').then(m => ({ default: m.DraftReviewsView })));
const ModificationRequestsView = React.lazy(() => import('./components/views/ModificationRequestsView').then(m => ({ default: m.ModificationRequestsView })));
const PublicSharedAgreementView = React.lazy(() => import('./components/views/PublicSharedAgreementView').then(m => ({ default: m.PublicSharedAgreementView })));
const PublicDraftReviewView = React.lazy(() => import('./components/views/PublicDraftReviewView').then(m => ({ default: m.PublicDraftReviewView })));
const TemplateBuilderView = React.lazy(() => import('./components/views/TemplateBuilderView').then(m => ({ default: m.TemplateBuilderView })));
const DocumentsReceiptsView = React.lazy(() => import('./components/views/DocumentsReceiptsView').then(m => ({ default: m.DocumentsReceiptsView })));
const InvoicesView = React.lazy(() => import('./components/views/InvoicesView').then(m => ({ default: m.InvoicesView })));
const ReportsAnalyticsView = React.lazy(() => import('./components/views/ReportsAnalyticsView').then(m => ({ default: m.ReportsAnalyticsView })));
const TeamRolesView = React.lazy(() => import('./components/views/TeamRolesView').then(m => ({ default: m.TeamRolesView })));
const BrandingDomainView = React.lazy(() => import('./components/views/BrandingDomainView').then(m => ({ default: m.BrandingDomainView })));
const WebhooksView = React.lazy(() => import('./components/views/WebhooksView').then(m => ({ default: m.WebhooksView })));
const InterviewFormsView = React.lazy(() => import('./components/views/InterviewFormsView').then(m => ({ default: m.InterviewFormsView })));
const InterviewAppointmentsView = React.lazy(() => import('./components/views/InterviewAppointmentsView').then(m => ({ default: m.InterviewAppointmentsView })));
const PublicInterviewFormView = React.lazy(() => import('./components/views/PublicInterviewFormView').then(m => ({ default: m.PublicInterviewFormView })));
const EmployeesView = React.lazy(() => import('./components/views/EmployeesView').then(m => ({ default: m.EmployeesView })));
const DocumentVaultView = React.lazy(() => import('./components/views/DocumentVaultView').then(m => ({ default: m.DocumentVaultView })));
const OnboardingView = React.lazy(() => import('./components/views/OnboardingView').then(m => ({ default: m.OnboardingView })));
const PublicOnboardingPortalView = React.lazy(() => import('./components/views/PublicOnboardingPortalView').then(m => ({ default: m.PublicOnboardingPortalView })));
const OperationsView = React.lazy(() => import('./components/views/OperationsView').then(m => ({ default: m.OperationsView })));
const InternalNotesView = React.lazy(() => import('./components/views/InternalNotesView').then(m => ({ default: m.InternalNotesView })));
const SubscriptionView = React.lazy(() => import('./components/views/SubscriptionView').then(m => ({ default: m.SubscriptionView })));
const SuperAdminTenantsView = React.lazy(() => import('./components/views/SuperAdminTenantsView').then(m => ({ default: m.SuperAdminTenantsView })));
const SuperAdminPricingView = React.lazy(() => import('./components/views/SuperAdminPricingView').then(m => ({ default: m.SuperAdminPricingView })));
const SuperAdminAnalyticsView = React.lazy(() => import('./components/views/SuperAdminAnalyticsView').then(m => ({ default: m.SuperAdminAnalyticsView })));
const SuperAdminIntegrationsView = React.lazy(() => import('./components/views/SuperAdminIntegrationsView').then(m => ({ default: m.SuperAdminIntegrationsView })));
const SuperAdminSupportView = React.lazy(() => import('./components/views/SuperAdminSupportView').then(m => ({ default: m.SuperAdminSupportView })));
const SuperAdminFeatureFlagsView = React.lazy(() => import('./components/views/SuperAdminFeatureFlagsView').then(m => ({ default: m.SuperAdminFeatureFlagsView })));
const SuperAdminSalesInquiriesView = React.lazy(() => import('./components/views/SuperAdminSalesInquiriesView').then(m => ({ default: m.SuperAdminSalesInquiriesView })));
const RegisterCompanyView = React.lazy(() => import('./components/views/RegisterCompanyView').then(m => ({ default: m.RegisterCompanyView })));
const PricingView = React.lazy(() => import('./components/views/PricingView').then(m => ({ default: m.PricingView })));
const ContactSalesView = React.lazy(() => import('./components/views/ContactSalesView').then(m => ({ default: m.ContactSalesView })));
const AcceptInviteView = React.lazy(() => import('./components/views/AcceptInviteView').then(m => ({ default: m.AcceptInviteView })));
const LegalView = React.lazy(() => import('./components/views/LegalView').then(m => ({ default: m.LegalView })));
const SubscriptionExpiredView = React.lazy(() => import('./components/views/SubscriptionExpiredView').then(m => ({ default: m.SubscriptionExpiredView })));
const AIAssistantView = React.lazy(() => import('./components/views/AIAssistantView').then(m => ({ default: m.AIAssistantView })));
const AITrainerView = React.lazy(() => import('./components/views/AITrainerView').then(m => ({ default: m.AITrainerView })));
const ScanAgreementView = React.lazy(() => import('./components/views/ScanAgreementView').then(m => ({ default: m.ScanAgreementView })));
const WhatsAppServiceView = React.lazy(() => import('./components/views/WhatsAppServiceView').then(m => ({ default: m.WhatsAppServiceView })));
const DemoAgreementView = React.lazy(() => import('./components/views/DemoAgreementView').then(m => ({ default: m.DemoAgreementView })));
const AcademyView = React.lazy(() => import('./components/views/AcademyView').then(m => ({ default: m.AcademyView })));
const SupportDeskView = React.lazy(() => import('./components/views/SupportDeskView').then(m => ({ default: m.SupportDeskView })));

// Lazy-loaded Modals
const RecipientPortalModal = React.lazy(() => import('./components/modals/RecipientPortalModal').then(m => ({ default: m.RecipientPortalModal })));
const NewAgreementModal = React.lazy(() => import('./components/modals/NewAgreementModal').then(m => ({ default: m.NewAgreementModal })));

const AppContent: React.FC = () => {
  const { activeView, setActiveView, authLoading, currentRole, entitlements } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const isRootAdmin = currentRole === 'platform_owner' || currentRole === 'super_admin';

  useEffect(() => {
    return initAutoUpdateWatcher();
  }, []);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center glass-canvas text-slate-600 dark:text-slate-300 text-xs font-medium p-6">
        <div className="glass-panel-elevated rounded-2xl px-6 py-4 flex items-center gap-3">
          <span className="h-2.5 w-2.5 rounded-full bg-brand-600 animate-pulse" />
          <span>Loading GSIGN workspace...</span>
        </div>
      </div>
    );
  }

  const renderActiveView = () => {
    // For expired subscriptions, show the expired view unless navigating to subscription/billing or standalone pages
    if (
      entitlements?.is_expired &&
      !isRootAdmin &&
      !['subscription', 'landing', 'signin', 'register_company', 'pricing', 'contact_sales', 'accept_invite', 'privacy_policy', 'terms_conditions'].includes(activeView)
    ) {
      return <SubscriptionExpiredView />;
    }
    switch (activeView) {
      case 'dashboard':
        return isRootAdmin ? <SuperAdminTenantsView /> : <DashboardView />;
      case 'agreements':
        return <AgreementsView />;
      case 'agreement_builder':
        return <DynamicAgreementBuilderView />;
      case 'agreement_detail':
        return <AgreementDetailView />;
      case 'templates':
        return <TemplateBuilderView />;
      case 'documents_receipts':
        return <DocumentsReceiptsView />;
      case 'invoices':
        return <InvoicesView />;
      case 'reports':
        return <ReportsAnalyticsView />;
      case 'superadmin_analytics':
        return isRootAdmin ? <SuperAdminAnalyticsView /> : <DashboardView />;
      case 'team_roles':
        return <TeamRolesView />;
      case 'branding_domain':
        return <BrandingDomainView />;
      case 'webhooks':
        return <WebhooksView />;
      case 'subscription':
        return <SubscriptionView />;
      case 'ai_assistant':
        return <AIAssistantView />;
      case 'interview_forms':
        return <InterviewFormsView />;
      case 'interview_appointments':
        return <InterviewAppointmentsView />;
      case 'employees':
        return <EmployeesView />;
      case 'vault':
        return <DocumentVaultView />;
      case 'draft_reviews':
        return <DraftReviewsView />;
      case 'modification_requests':
        return <ModificationRequestsView />;
      case 'public_shared_agreement': {
        const token = new URLSearchParams(window.location.search).get('shared_agreement') || '';
        return <PublicSharedAgreementView token={token} />;
      }
      case 'public_draft_review': {
        const token = new URLSearchParams(window.location.search).get('draft_review') || '';
        return <PublicDraftReviewView token={token} />;
      }
      case 'onboarding':
        return <OnboardingView />;
      case 'operations':
        return <OperationsView />;
      case 'notes_queries':
        return <InternalNotesView />;
      case 'ai_trainer':
        return <AITrainerView />;
      case 'scan_to_agreement':
        return <ScanAgreementView />;
      case 'whatsapp_service':
        return <WhatsAppServiceView />;
      case 'demo_agreement':
        return <DemoAgreementView />;
      case 'academy':
        return <AcademyView />;
      case 'support_desk':
        return <SupportDeskView />;
      case 'superadmin_tenants':
        return isRootAdmin ? <SuperAdminTenantsView /> : <DashboardView />;
      case 'superadmin_pricing':
        return isRootAdmin ? <SuperAdminPricingView /> : <DashboardView />;
      case 'superadmin_integrations':
        return isRootAdmin ? <SuperAdminIntegrationsView /> : <DashboardView />;
      case 'superadmin_support':
        return isRootAdmin ? <SuperAdminSupportView /> : <DashboardView />;
      case 'superadmin_flags':
        return isRootAdmin ? <SuperAdminFeatureFlagsView /> : <DashboardView />;
      case 'superadmin_sales_inquiries':
        return isRootAdmin ? <SuperAdminSalesInquiriesView /> : <DashboardView />;
      case 'landing':
      case 'signin':
        return <SignInView />;
      case 'register_company':
        return <RegisterCompanyView />;
      case 'pricing':
        return <PricingView />;
      case 'contact_sales':
        return <ContactSalesView />;
      case 'accept_invite':
        return <AcceptInviteView />;
      case 'privacy_policy':
        return <LegalView mode="privacy" />;
      case 'terms_conditions':
        return <LegalView mode="terms" />;
      case 'public_interview_form':
        return <PublicInterviewFormView />;
      case 'public_onboarding':
        return <PublicOnboardingPortalView />;
      default:
        return isRootAdmin ? <SuperAdminTenantsView /> : <DashboardView />;
    }
  };

  const isStandaloneView = [
    'landing',
    'signin',
    'register_company',
    'pricing',
    'contact_sales',
    'accept_invite',
    'privacy_policy',
    'terms_conditions',
    'public_interview_form',
    'public_onboarding',
    'public_shared_agreement',
    'public_draft_review',
  ].includes(activeView);

  if (isStandaloneView) {
    return (
      <div className="min-h-screen glass-canvas text-slate-900 dark:text-slate-100 transition-colors duration-200 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <Suspense fallback={<ViewSkeleton />}>
          <div key={activeView} className="glass-page-enter">
            {renderActiveView()}
          </div>
        </Suspense>
        <Suspense fallback={null}>
          <RecipientPortalModal />
        </Suspense>
        <ToastContainer />
      </div>
    );
  }

  return (
    <div className="min-h-screen glass-canvas text-slate-900 dark:text-slate-100 antialiased selection:bg-violet-500 selection:text-white transition-colors duration-200 overflow-x-hidden p-2 sm:p-3 lg:p-5 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3 focus:py-2 focus:rounded-lg focus:bg-violet-600 focus:text-white focus:text-xs focus:font-medium"
      >
        Skip to main content
      </a>

      {/* Large Rounded Outer Application Shell matching visual reference */}
      <div className="mx-auto max-w-[1480px] min-h-screen sm:min-h-[calc(100vh-1.5rem)] lg:min-h-[calc(100vh-2.5rem)] sm:rounded-[30px] glass-app-shell flex gap-4 lg:gap-5 p-3 sm:p-4 lg:p-5">
        {/* Separate Floating Rounded Sidebar */}
        <Sidebar isOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />

        {/* Main Workspace Area */}
        <div className="flex-1 flex flex-col min-w-0">
          <Header onOpenMenu={() => setMobileMenuOpen(true)} />
          <main id="main-content" tabIndex={-1} className="flex-1 pt-4 sm:pt-5 pb-4 px-1 sm:px-2 outline-none">
            <Suspense fallback={<ViewSkeleton />}>
              <div key={activeView} className="glass-page-enter">
                {renderActiveView()}
              </div>
            </Suspense>
          </main>
        </div>
      </div>

      {/* Floating Support Desk Launcher */}
      {activeView !== 'support_desk' && (
        <button
          type="button"
          onClick={() => setActiveView('support_desk')}
          title="Support Desk"
          aria-label="Open Support Desk"
          className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-5 z-30 h-12 w-12 rounded-2xl glass-btn-primary shadow-lg flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer"
        >
          <LifeBuoy size={22} />
        </button>
      )}

      {/* Modals & Overlays */}
      <Suspense fallback={null}>
        <RecipientPortalModal />
        <NewAgreementModal />
      </Suspense>
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <ErrorBoundary>
          <AppContent />
        </ErrorBoundary>
      </AppProvider>
    </ErrorBoundary>
  );
}
