export const WEBHOOK_EVENT_CATALOG = [
  { event: 'agreement.created', category: 'Agreements', description: 'Triggered when a new agreement draft is created.' },
  { event: 'agreement.sent', category: 'Agreements', description: 'Triggered when an agreement is dispatched to recipients for signing.' },
  { event: 'agreement.viewed', category: 'Agreements', description: 'Triggered when a recipient opens the signing portal.' },
  { event: 'agreement.signed', category: 'Agreements', description: 'Triggered when a recipient submits a signature.' },
  { event: 'agreement.completed', category: 'Agreements', description: 'Triggered when all required signers have completed an agreement.' },
  { event: 'agreement.rejected', category: 'Agreements', description: 'Triggered when a recipient declines an agreement.' },
  { event: 'agreement.cancelled', category: 'Agreements', description: 'Triggered when an agreement is cancelled by the workspace.' },
  { event: 'agreement.expired', category: 'Agreements', description: 'Triggered when an agreement expires before completion.' },
  { event: 'recipient.added', category: 'Recipients', description: 'Triggered when a recipient is added to a signing request.' },
  { event: 'recipient.completed', category: 'Recipients', description: 'Triggered when an individual recipient completes their required signing steps.' },
  { event: 'recipient.declined', category: 'Recipients', description: 'Triggered when an individual recipient declines to sign.' },
  { event: 'document.completed', category: 'Documents', description: 'Triggered when the final signed PDF package is generated.' },
  { event: 'document.deleted', category: 'Documents', description: 'Triggered when a document record is removed.' },
  { event: 'subscription.activated', category: 'Subscriptions', description: 'Triggered when a workspace subscription is activated.' },
  { event: 'subscription.renewed', category: 'Subscriptions', description: 'Triggered when a workspace subscription is renewed.' },
  { event: 'subscription.expired', category: 'Subscriptions', description: 'Triggered when a workspace subscription expires.' },
] as const;

export type WebhookEventType =
  | (typeof WEBHOOK_EVENT_CATALOG)[number]['event']
  | 'webhook.test';

export const ALLOWED_SUBSCRIBABLE_EVENTS = new Set<string>(
  WEBHOOK_EVENT_CATALOG.map((e) => e.event),
);

export type WebhookDeliveryStatus =
  | 'pending'
  | 'processing'
  | 'delivered'
  | 'failed'
  | 'cancelled';
