-- Migration 022: Interview Appointment Scheduling, AI Agreement Risk Review,
-- Completed Agreement Share Links, and Draft PDF & Scanned Agreement Review (with strict RLS)

-- 1. Interview Appointments (linked to interview_forms & interview_submissions)
CREATE TABLE IF NOT EXISTS public.interview_appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    submission_id UUID NOT NULL REFERENCES public.interview_submissions(id) ON DELETE CASCADE,
    form_id UUID NOT NULL REFERENCES public.interview_forms(id) ON DELETE CASCADE,
    candidate_name VARCHAR(255) NOT NULL,
    candidate_email VARCHAR(255),
    position_applied VARCHAR(255),
    title VARCHAR(255) NOT NULL,
    scheduled_start TIMESTAMPTZ NOT NULL,
    scheduled_end TIMESTAMPTZ NOT NULL,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes >= 5 AND duration_minutes <= 480),
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    interview_mode VARCHAR(32) NOT NULL DEFAULT 'Video' CHECK (interview_mode IN ('Video', 'In-Person', 'Phone')),
    location_or_link TEXT,
    interviewers_json JSONB NOT NULL DEFAULT '[]',
    participants_json JSONB NOT NULL DEFAULT '[]',
    reminder_minutes_before INTEGER[] NOT NULL DEFAULT '{1440, 60}',
    reminders_sent_json JSONB NOT NULL DEFAULT '{}',
    status VARCHAR(24) NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'Rescheduled', 'Completed', 'Cancelled')),
    notes TEXT NOT NULL DEFAULT '',
    cancellation_reason TEXT,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_interview_appointments_tenant_start
    ON public.interview_appointments(tenant_id, scheduled_start DESC);
CREATE INDEX IF NOT EXISTS idx_interview_appointments_submission
    ON public.interview_appointments(tenant_id, submission_id);

ALTER TABLE public.interview_appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_appointments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_interview_appointments ON public.interview_appointments;
CREATE POLICY tenant_isolation_interview_appointments ON public.interview_appointments
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.interview_appointment_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    appointment_id UUID NOT NULL REFERENCES public.interview_appointments(id) ON DELETE CASCADE,
    event_type VARCHAR(32) NOT NULL,
    actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    actor_email VARCHAR(255),
    details_json JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_interview_appointment_events_appt
    ON public.interview_appointment_events(tenant_id, appointment_id, created_at DESC);

ALTER TABLE public.interview_appointment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_appointment_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_interview_appointment_events ON public.interview_appointment_events;
CREATE POLICY tenant_isolation_interview_appointment_events ON public.interview_appointment_events
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

-- 2. AI Agreement Understanding and Risk Review
CREATE TABLE IF NOT EXISTS public.ai_agreement_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    agreement_id UUID REFERENCES public.agreements(id) ON DELETE SET NULL,
    source_title VARCHAR(255) NOT NULL,
    source_type VARCHAR(32) NOT NULL DEFAULT 'agreement' CHECK (source_type IN ('agreement', 'upload', 'text')),
    jurisdiction VARCHAR(128),
    document_context TEXT,
    summary TEXT NOT NULL,
    overall_risk_level VARCHAR(24) NOT NULL DEFAULT 'Medium' CHECK (overall_risk_level IN ('Informational', 'Low', 'Medium', 'High', 'Critical')),
    findings_json JSONB NOT NULL DEFAULT '[]',
    obligations_json JSONB NOT NULL DEFAULT '[]',
    key_dates_json JSONB NOT NULL DEFAULT '[]',
    provider VARCHAR(32) NOT NULL DEFAULT 'gemini',
    model VARCHAR(64),
    disclaimer TEXT NOT NULL,
    reviewed_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_agreement_reviews_tenant_created
    ON public.ai_agreement_reviews(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_agreement_reviews_agreement
    ON public.ai_agreement_reviews(tenant_id, agreement_id) WHERE agreement_id IS NOT NULL;

ALTER TABLE public.ai_agreement_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_agreement_reviews FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_ai_agreement_reviews ON public.ai_agreement_reviews;
CREATE POLICY tenant_isolation_ai_agreement_reviews ON public.ai_agreement_reviews
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

-- 3. Completed Agreement Secure Share Links
CREATE TABLE IF NOT EXISTS public.agreement_share_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    agreement_id UUID NOT NULL REFERENCES public.agreements(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    token_encrypted TEXT,
    label VARCHAR(255),
    allow_download BOOLEAN NOT NULL DEFAULT true,
    require_passcode BOOLEAN NOT NULL DEFAULT false,
    passcode_hash VARCHAR(128),
    max_views INTEGER,
    view_count INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    revoked_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_accessed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_agreement_share_links_agreement
    ON public.agreement_share_links(tenant_id, agreement_id, created_at DESC);

ALTER TABLE public.agreement_share_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agreement_share_links FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_agreement_share_links ON public.agreement_share_links;
CREATE POLICY tenant_isolation_agreement_share_links ON public.agreement_share_links
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

-- 4. Draft PDF and Scanned Agreement Review
CREATE TABLE IF NOT EXISTS public.draft_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    agreement_id UUID REFERENCES public.agreements(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status VARCHAR(32) NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Under Review', 'Changes Requested', 'Approved', 'Finalised')),
    revision_number INTEGER NOT NULL DEFAULT 1,
    draft_source VARCHAR(32) NOT NULL DEFAULT 'prepared' CHECK (draft_source IN ('prepared', 'uploaded_pdf')),
    draft_storage_provider VARCHAR(32),
    draft_storage_bucket VARCHAR(128),
    draft_storage_key TEXT,
    draft_file_name VARCHAR(255),
    draft_sha256 VARCHAR(64),
    scanned_storage_provider VARCHAR(32),
    scanned_storage_bucket VARCHAR(128),
    scanned_storage_key TEXT,
    scanned_file_name VARCHAR(255),
    scanned_sha256 VARCHAR(64),
    reviewers_json JSONB NOT NULL DEFAULT '[]',
    approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    finalised_at TIMESTAMPTZ,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_draft_reviews_tenant_status
    ON public.draft_reviews(tenant_id, status, updated_at DESC);

ALTER TABLE public.draft_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.draft_reviews FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_draft_reviews ON public.draft_reviews;
CREATE POLICY tenant_isolation_draft_reviews ON public.draft_reviews
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.draft_review_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    review_id UUID NOT NULL REFERENCES public.draft_reviews(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL DEFAULT 1,
    author_name VARCHAR(255) NOT NULL,
    author_email VARCHAR(255),
    action_type VARCHAR(32) NOT NULL DEFAULT 'comment' CHECK (action_type IN ('comment', 'changes_requested', 'approved', 'revised', 'finalised')),
    comment TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_draft_review_comments_review
    ON public.draft_review_comments(tenant_id, review_id, created_at ASC);

ALTER TABLE public.draft_review_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.draft_review_comments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_draft_review_comments ON public.draft_review_comments;
CREATE POLICY tenant_isolation_draft_review_comments ON public.draft_review_comments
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
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_appointments TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_appointment_events TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_agreement_reviews TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.agreement_share_links TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.draft_reviews TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.draft_review_comments TO gsign_app;
    END IF;
END
$$;
