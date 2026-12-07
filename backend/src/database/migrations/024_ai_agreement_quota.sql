-- Migration 024: Track agreements created via INK AI Assistant for plan-based monthly quota enforcement

ALTER TABLE agreements
    ADD COLUMN IF NOT EXISTS created_via_ai BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_agreements_ai_quota
    ON agreements (tenant_id, created_via_ai, created_at)
    WHERE created_via_ai = true;
