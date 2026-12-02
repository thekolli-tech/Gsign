-- Migration 021: Employee Records, Client & Employee Document Vault, Onboarding, Operational Tracking, and Internal Notes/Queries with strict RLS

ALTER TABLE public.tenants
    ADD COLUMN IF NOT EXISTS auto_create_employee_on_offer_sign BOOLEAN NOT NULL DEFAULT false;

-- 1. Employee Records (separate from workspace login users & invitations)
CREATE TABLE IF NOT EXISTS public.employee_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    employee_code VARCHAR(32) NOT NULL,
    offer_agreement_id UUID REFERENCES public.agreements(id) ON DELETE SET NULL,
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(32),
    department VARCHAR(64) NOT NULL DEFAULT 'HR',
    designation VARCHAR(160) NOT NULL DEFAULT '',
    employment_type VARCHAR(64) NOT NULL DEFAULT 'Full-time',
    employment_status VARCHAR(32) NOT NULL DEFAULT 'Offer Accepted' CHECK (
        employment_status IN (
            'Offer Accepted', 'Onboarding', 'Active', 'On Probation',
            'Confirmed', 'On Leave', 'Notice Period', 'Exited', 'Archived'
        )
    ),
    joining_date DATE,
    probation_start_date DATE,
    probation_end_date DATE,
    probation_status VARCHAR(32) NOT NULL DEFAULT 'Not Started' CHECK (
        probation_status IN ('Not Started', 'In Progress', 'Completed', 'Extended', 'Terminated')
    ),
    reporting_manager VARCHAR(255),
    work_location VARCHAR(255),
    salary_compensation TEXT,
    emergency_contact_name VARCHAR(255),
    emergency_contact_phone VARCHAR(32),
    emergency_contact_relation VARCHAR(64),
    employment_history JSONB NOT NULL DEFAULT '[]',
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, employee_code)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_employee_records_offer_unique
    ON public.employee_records(tenant_id, offer_agreement_id)
    WHERE offer_agreement_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_employee_records_tenant_status
    ON public.employee_records(tenant_id, employment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_employee_records_probation
    ON public.employee_records(tenant_id, probation_end_date)
    WHERE probation_end_date IS NOT NULL;

ALTER TABLE public.employee_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_records FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_employee_records ON public.employee_records;
CREATE POLICY tenant_isolation_employee_records ON public.employee_records
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

-- 2. Client & Employee Document Vault
CREATE TABLE IF NOT EXISTS public.vault_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    owner_type VARCHAR(32) NOT NULL CHECK (owner_type IN ('employee', 'client', 'agreement', 'company')),
    employee_id UUID REFERENCES public.employee_records(id) ON DELETE CASCADE,
    agreement_id UUID REFERENCES public.agreements(id) ON DELETE SET NULL,
    client_name VARCHAR(255),
    client_email VARCHAR(255),
    category VARCHAR(64) NOT NULL,
    folder_name VARCHAR(120) NOT NULL DEFAULT 'General',
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(128) NOT NULL,
    byte_size BIGINT NOT NULL CHECK (byte_size > 0),
    sha256_hash VARCHAR(64) NOT NULL,
    storage_provider VARCHAR(32) NOT NULL,
    storage_bucket VARCHAR(128) NOT NULL,
    storage_key TEXT NOT NULL,
    expiry_date DATE,
    verification_status VARCHAR(32) NOT NULL DEFAULT 'pending_review' CHECK (
        verification_status IN ('pending_review', 'verified', 'rejected')
    ),
    reviewer_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    reviewer_name VARCHAR(255),
    reviewer_comment TEXT,
    reviewed_at TIMESTAMPTZ,
    is_sensitive BOOLEAN NOT NULL DEFAULT false,
    uploaded_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    uploaded_by_name VARCHAR(255),
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vault_documents_tenant_owner
    ON public.vault_documents(tenant_id, owner_type, verification_status, created_at DESC)
    WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_vault_documents_employee
    ON public.vault_documents(employee_id, category)
    WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_vault_documents_expiry
    ON public.vault_documents(tenant_id, expiry_date)
    WHERE deleted_at IS NULL AND expiry_date IS NOT NULL;

ALTER TABLE public.vault_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vault_documents FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_vault_documents ON public.vault_documents;
CREATE POLICY tenant_isolation_vault_documents ON public.vault_documents
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

-- 3. Employee Onboarding & Tasks
CREATE TABLE IF NOT EXISTS public.employee_onboardings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES public.employee_records(id) ON DELETE CASCADE,
    offer_agreement_id UUID REFERENCES public.agreements(id) ON DELETE SET NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'Not Started' CHECK (
        status IN (
            'Not Started', 'In Progress', 'Awaiting Documents', 'Awaiting Verification',
            'Ready to Join', 'Joined', 'On Hold', 'Cancelled'
        )
    ),
    joining_date DATE,
    rescheduled_joining_date DATE,
    joined_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    cancelled_reason TEXT,
    reviewer_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    reviewer_name VARCHAR(255),
    portal_token_hash VARCHAR(64) UNIQUE,
    portal_token_expires_at TIMESTAMPTZ,
    portal_token_revoked_at TIMESTAMPTZ,
    required_categories JSONB NOT NULL DEFAULT '["Identity documents","Address proof","PAN and tax documents","Educational certificates"]',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_employee_onboardings_tenant_status
    ON public.employee_onboardings(tenant_id, status, joining_date);

ALTER TABLE public.employee_onboardings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_onboardings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_employee_onboardings ON public.employee_onboardings;
CREATE POLICY tenant_isolation_employee_onboardings ON public.employee_onboardings
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.onboarding_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    onboarding_id UUID NOT NULL REFERENCES public.employee_onboardings(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    task_type VARCHAR(32) NOT NULL DEFAULT 'checklist' CHECK (
        task_type IN ('checklist', 'document_upload', 'verification', 'hr_action')
    ),
    required_category VARCHAR(64),
    is_required BOOLEAN NOT NULL DEFAULT true,
    is_employee_task BOOLEAN NOT NULL DEFAULT true,
    status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'submitted', 'completed', 'skipped')
    ),
    due_date DATE,
    completed_at TIMESTAMPTZ,
    completed_by_name VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_onboarding_tasks_onboarding
    ON public.onboarding_tasks(onboarding_id, status);

ALTER TABLE public.onboarding_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_tasks FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_onboarding_tasks ON public.onboarding_tasks;
CREATE POLICY tenant_isolation_onboarding_tasks ON public.onboarding_tasks
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

-- 4. Operational Tracking Tasks
CREATE TABLE IF NOT EXISTS public.operational_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category VARCHAR(48) NOT NULL DEFAULT 'general',
    priority VARCHAR(16) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    status VARCHAR(24) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
    due_date DATE,
    assigned_to_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    assigned_to_name VARCHAR(255),
    employee_id UUID REFERENCES public.employee_records(id) ON DELETE SET NULL,
    agreement_id UUID REFERENCES public.agreements(id) ON DELETE SET NULL,
    onboarding_id UUID REFERENCES public.employee_onboardings(id) ON DELETE SET NULL,
    client_name VARCHAR(255),
    completed_at TIMESTAMPTZ,
    completed_by_name VARCHAR(255),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operational_tasks_tenant_status
    ON public.operational_tasks(tenant_id, status, due_date);

ALTER TABLE public.operational_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operational_tasks FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_operational_tasks ON public.operational_tasks;
CREATE POLICY tenant_isolation_operational_tasks ON public.operational_tasks
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

-- 5. Operational Notes, Comments & Query Management
CREATE TABLE IF NOT EXISTS public.operational_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    target_type VARCHAR(32) NOT NULL CHECK (
        target_type IN ('employee', 'agreement', 'onboarding', 'client', 'vault_document')
    ),
    target_id VARCHAR(128) NOT NULL,
    parent_note_id UUID REFERENCES public.operational_notes(id) ON DELETE CASCADE,
    note_kind VARCHAR(24) NOT NULL DEFAULT 'note' CHECK (note_kind IN ('note', 'comment', 'query')),
    title VARCHAR(200),
    body TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'Open' CHECK (
        status IN ('Open', 'Assigned', 'In Progress', 'Resolved', 'Closed')
    ),
    priority VARCHAR(16) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    assigned_to_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    assigned_to_name VARCHAR(255),
    follow_up_date DATE,
    author_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    author_name VARCHAR(255) NOT NULL,
    author_role VARCHAR(64) NOT NULL,
    is_private BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operational_notes_target
    ON public.operational_notes(tenant_id, target_type, target_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_operational_notes_status
    ON public.operational_notes(tenant_id, status, follow_up_date);

ALTER TABLE public.operational_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operational_notes FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_operational_notes ON public.operational_notes;
CREATE POLICY tenant_isolation_operational_notes ON public.operational_notes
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
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.employee_records TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vault_documents TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.employee_onboardings TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.onboarding_tasks TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.operational_tasks TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.operational_notes TO gsign_app;
    END IF;
END
$$;
