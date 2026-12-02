-- Migration 015: WhatsApp Business Cloud API Integration (configs, templates, messages, webhook dedup) with strict RLS

CREATE TABLE IF NOT EXISTS public.whatsapp_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
    phone_number_id VARCHAR(128),
    business_account_id VARCHAR(128),
    webhook_verify_token VARCHAR(160),
    is_enabled BOOLEAN NOT NULL DEFAULT false,
    status VARCHAR(32) NOT NULL DEFAULT 'unconfigured',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.whatsapp_configs
    ADD COLUMN IF NOT EXISTS access_token_ciphertext TEXT,
    ADD COLUMN IF NOT EXISTS app_secret_ciphertext TEXT,
    ADD COLUMN IF NOT EXISTS api_version VARCHAR(16) NOT NULL DEFAULT 'v21.0',
    ADD COLUMN IF NOT EXISTS notify_on_sent BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_on_viewed BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_on_signed BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_on_completed BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_on_rejected BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS fallback_to_email BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.whatsapp_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    template_key VARCHAR(64) NOT NULL,
    meta_template_name VARCHAR(128) NOT NULL,
    language_code VARCHAR(16) NOT NULL DEFAULT 'en',
    category VARCHAR(32) NOT NULL DEFAULT 'UTILITY',
    approval_status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
    body_preview TEXT NOT NULL DEFAULT '',
    variable_order TEXT[] NOT NULL DEFAULT '{}',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, template_key)
);

ALTER TABLE public.whatsapp_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_templates FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_whatsapp_templates ON public.whatsapp_templates;
CREATE POLICY tenant_isolation_whatsapp_templates ON public.whatsapp_templates
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.whatsapp_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    agreement_id UUID REFERENCES public.agreements(id) ON DELETE SET NULL,
    recipient_id UUID REFERENCES public.signing_recipients(id) ON DELETE SET NULL,
    template_key VARCHAR(64) NOT NULL,
    recipient_phone_e164 VARCHAR(32) NOT NULL,
    meta_message_id VARCHAR(128),
    idempotency_key VARCHAR(160),
    status VARCHAR(24) NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'fallback_email')),
    attempt_count INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    error_code VARCHAR(64),
    error_message VARCHAR(500),
    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    read_at TIMESTAMPTZ,
    failed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_whatsapp_messages_idempotency
    ON public.whatsapp_messages(tenant_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_meta_id
    ON public.whatsapp_messages(meta_message_id)
    WHERE meta_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_tenant_agr
    ON public.whatsapp_messages(tenant_id, agreement_id, created_at DESC);

ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_messages FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_whatsapp_messages ON public.whatsapp_messages;
CREATE POLICY tenant_isolation_whatsapp_messages ON public.whatsapp_messages
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.whatsapp_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id VARCHAR(160) NOT NULL UNIQUE,
    event_type VARCHAR(64) NOT NULL,
    phone_number_id VARCHAR(128),
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gsign_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.whatsapp_templates TO gsign_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.whatsapp_messages TO gsign_app;
        GRANT SELECT, INSERT ON TABLE public.whatsapp_webhook_events TO gsign_app;
    END IF;
END
$$;
