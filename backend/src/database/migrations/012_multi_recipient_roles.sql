-- Migration 012: Multi-Recipient Roles, Viewed Tracking, Sequential Invite Tracking, and Decline Reasons
ALTER TABLE public.signing_recipients
    ADD COLUMN IF NOT EXISTS recipient_role VARCHAR(24) NOT NULL DEFAULT 'SIGNER';

ALTER TABLE public.signing_recipients
    ADD COLUMN IF NOT EXISTS viewed_at TIMESTAMPTZ;

ALTER TABLE public.signing_recipients
    ADD COLUMN IF NOT EXISTS invite_sent_at TIMESTAMPTZ;

ALTER TABLE public.signing_recipients
    ADD COLUMN IF NOT EXISTS decline_reason TEXT;

ALTER TABLE public.signing_recipients
    ADD COLUMN IF NOT EXISTS last_reminded_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_signing_recipients_role
    ON public.signing_recipients(signing_request_id, recipient_role, signing_order);
