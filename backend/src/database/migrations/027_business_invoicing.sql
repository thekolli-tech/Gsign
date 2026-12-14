-- Migration 027: Business GST Tax Invoices, Credit Notes, Payment Receipts, Customers & Sequential Numbering
-- Rollback considerations: DROP TABLE IF EXISTS public.business_invoice_payments, public.business_invoices, public.invoice_customers, public.invoice_sequences CASCADE;

CREATE TABLE IF NOT EXISTS public.invoice_customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(64),
    billing_address TEXT,
    gstin VARCHAR(32),
    state_name VARCHAR(120),
    state_code VARCHAR(8),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_invoice_customers_tenant_name
    ON public.invoice_customers (tenant_id, name);

CREATE TABLE IF NOT EXISTS public.invoice_sequences (
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    invoice_kind VARCHAR(32) NOT NULL CHECK (invoice_kind IN ('GST_TAX_INVOICE', 'CREDIT_NOTE', 'PAYMENT_RECEIPT')),
    fiscal_year VARCHAR(16) NOT NULL,
    last_number INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (tenant_id, invoice_kind, fiscal_year)
);

CREATE TABLE IF NOT EXISTS public.business_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    invoice_kind VARCHAR(32) NOT NULL CHECK (invoice_kind IN ('GST_TAX_INVOICE', 'CREDIT_NOTE', 'PAYMENT_RECEIPT')),
    invoice_number VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Issued', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled')),
    customer_id UUID REFERENCES public.invoice_customers(id) ON DELETE SET NULL,
    agreement_id UUID REFERENCES public.agreements(id) ON DELETE SET NULL,
    related_invoice_id UUID REFERENCES public.business_invoices(id) ON DELETE SET NULL,
    share_token_hash VARCHAR(128) UNIQUE,
    share_expires_at TIMESTAMP WITH TIME ZONE,
    seller_name VARCHAR(255) NOT NULL DEFAULT '',
    seller_address TEXT NOT NULL DEFAULT '',
    seller_gstin VARCHAR(32) NOT NULL DEFAULT '',
    seller_state_name VARCHAR(120) NOT NULL DEFAULT '',
    seller_state_code VARCHAR(8) NOT NULL DEFAULT '',
    customer_name VARCHAR(255) NOT NULL DEFAULT '',
    customer_email VARCHAR(255) NOT NULL DEFAULT '',
    customer_address TEXT NOT NULL DEFAULT '',
    customer_gstin VARCHAR(32) NOT NULL DEFAULT '',
    place_of_supply VARCHAR(120) NOT NULL DEFAULT '',
    customer_state_code VARCHAR(8) NOT NULL DEFAULT '',
    invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE,
    is_intra_state BOOLEAN NOT NULL DEFAULT true,
    line_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
    discount_total NUMERIC(14,2) NOT NULL DEFAULT 0,
    additional_charges NUMERIC(14,2) NOT NULL DEFAULT 0,
    taxable_value NUMERIC(14,2) NOT NULL DEFAULT 0,
    cgst_total NUMERIC(14,2) NOT NULL DEFAULT 0,
    sgst_total NUMERIC(14,2) NOT NULL DEFAULT 0,
    igst_total NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_tax NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
    amount_paid NUMERIC(14,2) NOT NULL DEFAULT 0,
    balance_due NUMERIC(14,2) NOT NULL DEFAULT 0,
    amount_in_words TEXT NOT NULL DEFAULT '',
    bank_details JSONB,
    terms_and_conditions TEXT,
    authorized_signatory_name VARCHAR(255),
    notes TEXT,
    payment_reference VARCHAR(128),
    payment_method VARCHAR(64),
    transaction_id VARCHAR(128),
    payment_date DATE,
    payment_verified BOOLEAN NOT NULL DEFAULT false,
    razorpay_payment_id VARCHAR(128),
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    issued_at TIMESTAMP WITH TIME ZONE,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_business_invoices_tenant_number UNIQUE (tenant_id, invoice_number)
);

CREATE INDEX IF NOT EXISTS idx_business_invoices_tenant_kind_created
    ON public.business_invoices (tenant_id, invoice_kind, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_business_invoices_tenant_status
    ON public.business_invoices (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_business_invoices_customer
    ON public.business_invoices (tenant_id, customer_id);

CREATE TABLE IF NOT EXISTS public.business_invoice_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    invoice_id UUID NOT NULL REFERENCES public.business_invoices(id) ON DELETE CASCADE,
    payment_reference VARCHAR(128) NOT NULL,
    payment_method VARCHAR(64) NOT NULL,
    transaction_id VARCHAR(128),
    razorpay_payment_id VARCHAR(128),
    amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    verified BOOLEAN NOT NULL DEFAULT false,
    notes TEXT,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_business_invoice_payments_invoice
    ON public.business_invoice_payments (tenant_id, invoice_id, payment_date DESC);

-- Strict Tenant RLS & FORCE ROW LEVEL SECURITY
ALTER TABLE public.invoice_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_customers FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_invoice_customers ON public.invoice_customers;
CREATE POLICY tenant_isolation_invoice_customers ON public.invoice_customers
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

ALTER TABLE public.invoice_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_sequences FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_invoice_sequences ON public.invoice_sequences;
CREATE POLICY tenant_isolation_invoice_sequences ON public.invoice_sequences
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

ALTER TABLE public.business_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_invoices FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_business_invoices ON public.business_invoices;
CREATE POLICY tenant_isolation_business_invoices ON public.business_invoices
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);

ALTER TABLE public.business_invoice_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_invoice_payments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_business_invoice_payments ON public.business_invoice_payments;
CREATE POLICY tenant_isolation_business_invoice_payments ON public.business_invoice_payments
FOR ALL
USING (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
)
WITH CHECK (
    NULLIF(current_setting('app.is_super_admin', true), '') = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);
