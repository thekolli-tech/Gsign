export const SUPPORT_TICKET_STATUSES = [
  'open',
  'in_progress',
  'waiting_for_response',
  'resolved',
  'closed',
] as const;
export type SupportTicketStatus = (typeof SUPPORT_TICKET_STATUSES)[number];

export const SUPPORT_TICKET_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type SupportTicketPriority = (typeof SUPPORT_TICKET_PRIORITIES)[number];

export const FEATURE_REQUEST_STATUSES = [
  'submitted',
  'under_review',
  'planned',
  'in_progress',
  'completed',
  'declined',
] as const;
export type FeatureRequestStatus = (typeof FEATURE_REQUEST_STATUSES)[number];

export const MAX_SUPPORT_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_SUPPORT_ATTACHMENT_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.txt',
  '.csv',
  '.docx',
]);

export const SLA_HOURS_BY_PRIORITY: Record<SupportTicketPriority, number> = {
  urgent: 4,
  high: 24,
  medium: 48,
  low: 72,
};

export interface SupportActor {
  userId: string;
  email: string;
  fullName?: string;
  role?: string | null;
  isSuperAdmin?: boolean;
  isPlatformOwner?: boolean;
  permissions?: string[];
  tenantId?: string | null;
}

export interface UploadedSupportFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}
