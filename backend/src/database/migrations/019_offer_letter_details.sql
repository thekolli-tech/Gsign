-- Migration 019: Structured Offer Letter Details on Agreements & Versions

ALTER TABLE public.agreements
    ADD COLUMN IF NOT EXISTS offer_details JSONB;

ALTER TABLE public.agreement_versions
    ADD COLUMN IF NOT EXISTS offer_details JSONB;
