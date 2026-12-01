-- Migration 010: Pending Work Reminders & Notification Preferences with strict RLS
CREATE TABLE IF NOT EXISTS public.tenant_notification_preferences (
    tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    agreement_reminders_enabled BOOLEAN NOT NULL DEFAULT true,
    signature_reminders_enabled BOOLEAN NOT NULL DEFAULT true,
    invitation_reminders_enabled BOOLEAN NOT NULL DEFAULT true,
    document_reminders_enabled BOOLEAN NOT NULL DEFAULT true,
    subscription_reminders_enabled BOOLEAN NOT NULL DEFAULT true,
    external_signer_reminders_enabled BOOLEAN NOT NULL DEFAULT true,
    reminder_intervals_hours INTEGER[] NOT NULL DEFAULT ARRAY[0, 24, 72, 168],
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.tenant_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_notification_preferences FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_tenant_notif_prefs ON public.tenant_notification_preferences;
CREATE POLICY tenant_isolation_tenant_notif_prefs ON public.tenant_notification_preferences
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.user_notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    agreement_reminders_enabled BOOLEAN,
    signature_reminders_enabled BOOLEAN,
    invitation_reminders_enabled BOOLEAN,
    document_reminders_enabled BOOLEAN,
    subscription_reminders_enabled BOOLEAN,
    timezone VARCHAR(64),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_notif_prefs_tenant_user
    ON public.user_notification_preferences(tenant_id, user_id);

ALTER TABLE public.user_notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notification_preferences FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_user_notif_prefs ON public.user_notification_preferences;
CREATE POLICY tenant_isolation_user_notif_prefs ON public.user_notification_preferences
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.pending_work_reminders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    task_category VARCHAR(32) NOT NULL CHECK (task_category IN ('agreement', 'signature', 'invitation', 'document', 'subscription', 'external_signer')),
    task_type VARCHAR(64) NOT NULL,
    task_id VARCHAR(128) NOT NULL,
    recipient_scope VARCHAR(128) NOT NULL,
    recipient_email VARCHAR(255) NOT NULL,
    stage_index INTEGER NOT NULL DEFAULT 0,
    reminder_count INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
    first_detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_reminded_at TIMESTAMPTZ,
    next_reminder_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_outbox_id UUID,
    last_error_code VARCHAR(64),
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, task_type, task_id, recipient_scope)
);

CREATE INDEX IF NOT EXISTS idx_pending_work_reminders_due
    ON public.pending_work_reminders(status, next_reminder_at);
CREATE INDEX IF NOT EXISTS idx_pending_work_reminders_tenant
    ON public.pending_work_reminders(tenant_id, status);

ALTER TABLE public.pending_work_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pending_work_reminders FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_pending_work_reminders ON public.pending_work_reminders;
CREATE POLICY tenant_isolation_pending_work_reminders ON public.pending_work_reminders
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
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tenant_notification_preferences TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_notification_preferences TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pending_work_reminders TO gsign_app;
    END IF;
END
$$;
