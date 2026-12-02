-- Migration 018: Client Modification Requests (Pre-Signing Corrections) & Agreement Versioning with strict RLS

ALTER TABLE public.agreements
    ADD COLUMN IF NOT EXISTS current_version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE public.signing_recipients
    ADD COLUMN IF NOT EXISTS last_reviewed_version INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS public.agreement_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agreement_id UUID NOT NULL REFERENCES public.agreements(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL CHECK (version_number >= 1),
    content TEXT NOT NULL,
    document_hash VARCHAR(64) NOT NULL,
    fee_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    period VARCHAR(64) NOT NULL DEFAULT '12 months',
    created_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_by_name VARCHAR(255),
    change_summary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (agreement_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_agreement_versions_agreement
    ON public.agreement_versions(agreement_id, version_number DESC);

ALTER TABLE public.agreement_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agreement_versions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_agreement_versions ON public.agreement_versions;
CREATE POLICY tenant_isolation_agreement_versions ON public.agreement_versions
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.agreement_modification_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    agreement_id UUID NOT NULL REFERENCES public.agreements(id) ON DELETE CASCADE,
    signing_request_id UUID REFERENCES public.signing_requests(id) ON DELETE SET NULL,
    recipient_id UUID REFERENCES public.signing_recipients(id) ON DELETE SET NULL,
    requester_email VARCHAR(255) NOT NULL,
    requester_name VARCHAR(255) NOT NULL,
    agreement_version_at_request INTEGER NOT NULL DEFAULT 1,
    field_or_section VARCHAR(160) NOT NULL,
    current_value TEXT NOT NULL DEFAULT '',
    requested_value TEXT NOT NULL,
    reason TEXT NOT NULL,
    attachment_name VARCHAR(255),
    attachment_mime_type VARCHAR(128),
    attachment_byte_size BIGINT,
    attachment_storage_key TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'applied')),
    owner_response TEXT,
    reviewed_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    reviewed_by_name VARCHAR(255),
    reviewed_at TIMESTAMPTZ,
    applied_version INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agr_mod_req_tenant_status
    ON public.agreement_modification_requests(tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agr_mod_req_agreement
    ON public.agreement_modification_requests(agreement_id, created_at DESC);

ALTER TABLE public.agreement_modification_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agreement_modification_requests FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_agreement_modification_requests ON public.agreement_modification_requests;
CREATE POLICY tenant_isolation_agreement_modification_requests ON public.agreement_modification_requests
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
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.agreement_versions TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.agreement_modification_requests TO gsign_app;
    END IF;
END
$$;
