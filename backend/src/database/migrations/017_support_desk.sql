-- Migration 017: GSIGN Support Desk (Tickets, Conversations, Attachments, Knowledge Base, Feature Requests) with strict RLS

CREATE TABLE IF NOT EXISTS public.support_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number VARCHAR(32) NOT NULL UNIQUE,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    requester_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    requester_email VARCHAR(255) NOT NULL,
    requester_name VARCHAR(255) NOT NULL,
    assigned_to_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    assigned_to_name VARCHAR(255),
    subject VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(64) NOT NULL DEFAULT 'general',
    priority VARCHAR(24) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    status VARCHAR(32) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_for_response', 'resolved', 'closed')),
    due_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '48 hours'),
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_tenant_status
    ON public.support_tickets(tenant_id, status, priority, last_activity_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_requester
    ON public.support_tickets(tenant_id, requester_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_assignee
    ON public.support_tickets(assigned_to_user_id, status);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_support_tickets ON public.support_tickets;
CREATE POLICY tenant_isolation_support_tickets ON public.support_tickets
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.support_ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    author_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    author_name VARCHAR(255) NOT NULL,
    author_role VARCHAR(64) NOT NULL,
    body TEXT NOT NULL,
    is_internal_note BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_ticket_messages_ticket
    ON public.support_ticket_messages(ticket_id, created_at ASC);

ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_ticket_messages FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_support_ticket_messages ON public.support_ticket_messages;
CREATE POLICY tenant_isolation_support_ticket_messages ON public.support_ticket_messages
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.support_ticket_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
    message_id UUID REFERENCES public.support_ticket_messages(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    uploaded_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(128) NOT NULL,
    byte_size BIGINT NOT NULL CHECK (byte_size > 0),
    storage_key TEXT NOT NULL,
    is_internal BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_ticket_attachments_ticket
    ON public.support_ticket_attachments(ticket_id, created_at ASC);

ALTER TABLE public.support_ticket_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_ticket_attachments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_support_ticket_attachments ON public.support_ticket_attachments;
CREATE POLICY tenant_isolation_support_ticket_attachments ON public.support_ticket_attachments
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.support_kb_articles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    slug VARCHAR(160) NOT NULL,
    category VARCHAR(64) NOT NULL DEFAULT 'Getting Started',
    summary VARCHAR(500) NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    is_published BOOLEAN NOT NULL DEFAULT true,
    author_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    view_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_support_kb_articles_scope_slug
    ON public.support_kb_articles(COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid), slug);
CREATE INDEX IF NOT EXISTS idx_support_kb_articles_category
    ON public.support_kb_articles(category, is_published);

ALTER TABLE public.support_kb_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_kb_articles FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_support_kb_articles ON public.support_kb_articles;
CREATE POLICY tenant_isolation_support_kb_articles ON public.support_kb_articles
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.support_feature_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    submitted_by_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    requester_name VARCHAR(255) NOT NULL,
    requester_email VARCHAR(255) NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(64) NOT NULL DEFAULT 'Workflow',
    status VARCHAR(32) NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'planned', 'in_progress', 'completed', 'declined')),
    admin_notes TEXT,
    reviewed_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    votes_count INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_feature_requests_tenant_status
    ON public.support_feature_requests(tenant_id, status, created_at DESC);

ALTER TABLE public.support_feature_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_feature_requests FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_support_feature_requests ON public.support_feature_requests;
CREATE POLICY tenant_isolation_support_feature_requests ON public.support_feature_requests
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gsign_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_tickets TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_ticket_messages TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_ticket_attachments TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_kb_articles TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_feature_requests TO gsign_app;
    END IF;
END
$$;

-- Seed default global Knowledge Base articles (idempotent)
INSERT INTO public.support_kb_articles (tenant_id, title, slug, category, summary, content, is_published)
VALUES
(
    NULL,
    'How to Send an Agreement for Signature',
    'send-agreement-for-signature',
    'Agreements & Signing',
    'Step-by-step guide to creating an agreement, placing signature fields, and dispatching signing invitations.',
    '1. Open Agreements and click + New agreement.\n2. Choose a template or upload a PDF document.\n3. Enter recipient details and assign signature/initial fields.\n4. Review the pre-send preview and click Send for Signature.',
    true
),
(
    NULL,
    'Enabling MFA & Managing Workspace Security',
    'enabling-mfa-workspace-security',
    'Security & Access',
    'How workspace administrators and team members configure TOTP multi-factor authentication.',
    '1. Open the Sidebar footer and click Security: MFA & Passkeys.\n2. Scan the QR code using your authenticator app.\n3. Enter the 6-digit verification code to activate MFA.',
    true
),
(
    NULL,
    'Understanding Subscription Quotas & GST Invoices',
    'subscription-quotas-gst-invoices',
    'Billing & Subscriptions',
    'Details on monthly/annual document quotas, 18% GST calculation, and payment receipts.',
    'Each GSIGN workspace subscription includes monthly document quotas and seat limits. All paid plans include 18% GST itemized on your payment receipt in Documents & Receipts.',
    true
)
ON CONFLICT DO NOTHING;
