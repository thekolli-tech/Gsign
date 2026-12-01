-- Migration 014: WebAuthn User Passkeys with strict RLS

CREATE TABLE IF NOT EXISTS public.user_passkeys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
    credential_id TEXT NOT NULL UNIQUE,
    public_key_b64 TEXT NOT NULL,
    counter BIGINT NOT NULL DEFAULT 0 CHECK (counter >= 0),
    transports TEXT[] NOT NULL DEFAULT '{}',
    device_name VARCHAR(128) NOT NULL DEFAULT 'Passkey',
    aaguid VARCHAR(64),
    backed_up BOOLEAN NOT NULL DEFAULT false,
    revoked_at TIMESTAMPTZ,
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_passkeys_user_id
    ON public.user_passkeys(user_id, revoked_at);
CREATE INDEX IF NOT EXISTS idx_user_passkeys_credential_id
    ON public.user_passkeys(credential_id)
    WHERE revoked_at IS NULL;

ALTER TABLE public.user_passkeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_passkeys FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_passkeys_isolation ON public.user_passkeys;
CREATE POLICY user_passkeys_isolation ON public.user_passkeys
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR (tenant_id IS NOT NULL AND tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR (tenant_id IS NOT NULL AND tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gsign_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_passkeys TO gsign_app;
    END IF;
END
$$;
