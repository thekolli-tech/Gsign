-- Migration 011: Pay-As-You-Go Document Credits (wallets, purchases, auditable ledger) with strict RLS

CREATE TABLE IF NOT EXISTS public.document_credit_wallets (
    tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
    credits_purchased INTEGER NOT NULL DEFAULT 0 CHECK (credits_purchased >= 0),
    credits_consumed INTEGER NOT NULL DEFAULT 0 CHECK (credits_consumed >= 0),
    credits_reversed INTEGER NOT NULL DEFAULT 0 CHECK (credits_reversed >= 0),
    credits_remaining INTEGER NOT NULL DEFAULT 0 CHECK (credits_remaining >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.document_credit_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_credit_wallets FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_document_credit_wallets ON public.document_credit_wallets;
CREATE POLICY tenant_isolation_document_credit_wallets ON public.document_credit_wallets
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.document_credit_purchases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    package_code VARCHAR(32) NOT NULL CHECK (package_code IN ('single', 'starter_pack', 'value_pack')),
    package_name VARCHAR(64) NOT NULL,
    credits INTEGER NOT NULL CHECK (credits > 0),
    base_amount NUMERIC(12, 2) NOT NULL CHECK (base_amount > 0),
    gst_amount NUMERIC(12, 2) NOT NULL CHECK (gst_amount >= 0),
    total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount > 0),
    currency VARCHAR(8) NOT NULL DEFAULT 'INR',
    checkout_reference VARCHAR(128) NOT NULL UNIQUE,
    razorpay_order_id VARCHAR(128),
    razorpay_payment_id VARCHAR(128),
    payment_id UUID REFERENCES public.payments(id) ON DELETE SET NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED', 'REFUNDED')),
    metadata JSONB NOT NULL DEFAULT '{}',
    purchased_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    verified_at TIMESTAMPTZ,
    refunded_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_doc_credit_purchases_rzp_payment
    ON public.document_credit_purchases(razorpay_payment_id)
    WHERE razorpay_payment_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_doc_credit_purchases_rzp_order
    ON public.document_credit_purchases(razorpay_order_id)
    WHERE razorpay_order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_doc_credit_purchases_tenant_created
    ON public.document_credit_purchases(tenant_id, created_at DESC);

ALTER TABLE public.document_credit_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_credit_purchases FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_document_credit_purchases ON public.document_credit_purchases;
CREATE POLICY tenant_isolation_document_credit_purchases ON public.document_credit_purchases
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

CREATE TABLE IF NOT EXISTS public.document_credit_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    entry_type VARCHAR(32) NOT NULL CHECK (entry_type IN ('ALLOCATE', 'CONSUME', 'REFUND_REVERSAL')),
    credits_delta INTEGER NOT NULL,
    balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
    purchase_id UUID REFERENCES public.document_credit_purchases(id) ON DELETE SET NULL,
    agreement_id UUID REFERENCES public.agreements(id) ON DELETE SET NULL,
    reference_id VARCHAR(128),
    idempotency_key VARCHAR(160) NOT NULL,
    reason VARCHAR(255) NOT NULL,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_doc_credit_ledger_tenant_created
    ON public.document_credit_ledger(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_doc_credit_ledger_purchase
    ON public.document_credit_ledger(purchase_id)
    WHERE purchase_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_doc_credit_ledger_agreement
    ON public.document_credit_ledger(agreement_id)
    WHERE agreement_id IS NOT NULL;

ALTER TABLE public.document_credit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_credit_ledger FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_document_credit_ledger ON public.document_credit_ledger;
CREATE POLICY tenant_isolation_document_credit_ledger ON public.document_credit_ledger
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
        GRANT SELECT, INSERT, UPDATE ON TABLE public.document_credit_wallets TO gsign_app;
        GRANT SELECT, INSERT, UPDATE ON TABLE public.document_credit_purchases TO gsign_app;
        GRANT SELECT, INSERT ON TABLE public.document_credit_ledger TO gsign_app;
    END IF;
END
$$;
