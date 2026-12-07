-- Migration 025: Dynamic Agreement Builder drafts, metadata, and supporting attachments with strict RLS

ALTER TABLE agreements
    ADD COLUMN IF NOT EXISTS builder_metadata JSONB;

CREATE TABLE IF NOT EXISTS agreement_builder_drafts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    agreement_id UUID REFERENCES agreements(id) ON DELETE SET NULL,
    category_slug VARCHAR(120) NOT NULL,
    type_slug VARCHAR(120) NOT NULL,
    is_custom BOOLEAN NOT NULL DEFAULT false,
    custom_title VARCHAR(255),
    template_version VARCHAR(32) NOT NULL DEFAULT '1.0',
    jurisdiction VARCHAR(120) NOT NULL DEFAULT 'India',
    state_name VARCHAR(120) NOT NULL DEFAULT '',
    language VARCHAR(32) NOT NULL DEFAULT 'en',
    legal_review_acknowledged BOOLEAN NOT NULL DEFAULT false,
    form_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    supporting_attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
    generated_content TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'Draft',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_agreement_builder_drafts_tenant
    ON agreement_builder_drafts (tenant_id, updated_at DESC);

ALTER TABLE agreement_builder_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agreement_builder_drafts_tenant_isolation ON agreement_builder_drafts;
CREATE POLICY agreement_builder_drafts_tenant_isolation ON agreement_builder_drafts
    USING (
        NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
        OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    )
    WITH CHECK (
        NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
        OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
    );
