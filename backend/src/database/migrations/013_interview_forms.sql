-- Migration 013: QR-Based Public Interview Forms & Candidate Submissions with strict RLS

CREATE TABLE IF NOT EXISTS public.interview_forms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    company_name VARCHAR(255) NOT NULL,
    logo_data_url TEXT,
    privacy_policy_url TEXT,
    fields_json JSONB NOT NULL DEFAULT '[]',
    status VARCHAR(24) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'inactive', 'closed')),
    public_token_hash VARCHAR(64) UNIQUE,
    public_token_encrypted TEXT,
    notification_enabled BOOLEAN NOT NULL DEFAULT true,
    notification_emails TEXT[] NOT NULL DEFAULT '{}',
    send_candidate_confirmation BOOLEAN NOT NULL DEFAULT true,
    retention_days INTEGER NOT NULL DEFAULT 365 CHECK (retention_days >= 1),
    submission_count INTEGER NOT NULL DEFAULT 0 CHECK (submission_count >= 0),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_interview_forms_tenant_status
    ON public.interview_forms(tenant_id, status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_interview_forms_token_hash
    ON public.interview_forms(public_token_hash)
    WHERE public_token_hash IS NOT NULL;

ALTER TABLE public.interview_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_forms FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_interview_forms ON public.interview_forms;
CREATE POLICY tenant_isolation_interview_forms ON public.interview_forms
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.interview_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    form_id UUID NOT NULL REFERENCES public.interview_forms(id) ON DELETE CASCADE,
    submission_reference VARCHAR(64) NOT NULL UNIQUE,
    idempotency_key VARCHAR(128),
    candidate_name VARCHAR(255) NOT NULL,
    candidate_email VARCHAR(255),
    candidate_phone VARCHAR(64),
    position_applied VARCHAR(255),
    answers_json JSONB NOT NULL DEFAULT '[]',
    resume_storage_provider VARCHAR(32),
    resume_storage_bucket VARCHAR(128),
    resume_storage_key TEXT,
    resume_file_name VARCHAR(255),
    resume_mime_type VARCHAR(128),
    resume_size_bytes INTEGER,
    resume_sha256 VARCHAR(64),
    status VARCHAR(32) NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Reviewing', 'Shortlisted', 'Interview Scheduled', 'Selected', 'Rejected', 'Archived')),
    internal_notes TEXT NOT NULL DEFAULT '',
    privacy_consent_accepted BOOLEAN NOT NULL DEFAULT true,
    source_ip VARCHAR(64),
    user_agent TEXT,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_interview_submissions_tenant_form
    ON public.interview_submissions(tenant_id, form_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_interview_submissions_status
    ON public.interview_submissions(tenant_id, status, submitted_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_interview_submissions_dedup
    ON public.interview_submissions(form_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

ALTER TABLE public.interview_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_submissions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_interview_submissions ON public.interview_submissions;
CREATE POLICY tenant_isolation_interview_submissions ON public.interview_submissions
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
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_forms TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_submissions TO gsign_app;
    END IF;
END
$$;
