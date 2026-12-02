-- Migration 016: Custom Domains & White-Label Domain Management with strict RLS

CREATE TABLE IF NOT EXISTS public.custom_domains (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    domain VARCHAR(255) NOT NULL UNIQUE,
    verification_token VARCHAR(128) NOT NULL,
    txt_record_name VARCHAR(255) NOT NULL,
    cname_target VARCHAR(255) NOT NULL DEFAULT 'cname.vercel-dns.com',
    a_record_target VARCHAR(64) NOT NULL DEFAULT '76.76.21.21',
    ownership_verified BOOLEAN NOT NULL DEFAULT false,
    dns_configured BOOLEAN NOT NULL DEFAULT false,
    ssl_status VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (ssl_status IN ('pending', 'provisioning', 'active', 'error', 'disabled')),
    status VARCHAR(32) NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('pending_verification', 'verified', 'active', 'inactive', 'disabled', 'error')),
    is_default BOOLEAN NOT NULL DEFAULT false,
    last_error TEXT,
    vercel_domain_added BOOLEAN NOT NULL DEFAULT false,
    verified_at TIMESTAMPTZ,
    activated_at TIMESTAMPTZ,
    last_checked_at TIMESTAMPTZ,
    disabled_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    disabled_reason TEXT,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_custom_domains_tenant_status
    ON public.custom_domains(tenant_id, status, is_default);

CREATE UNIQUE INDEX IF NOT EXISTS idx_custom_domains_one_default_per_tenant
    ON public.custom_domains(tenant_id)
    WHERE is_default = true;

ALTER TABLE public.custom_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_domains FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_custom_domains ON public.custom_domains;
CREATE POLICY tenant_isolation_custom_domains ON public.custom_domains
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
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.custom_domains TO gsign_app;
    END IF;
END
$$;
