export type PendingTaskCategory =
  | 'agreement'
  | 'signature'
  | 'invitation'
  | 'document'
  | 'subscription'
  | 'external_signer';

export interface NotificationPreferenceSet {
  agreement_reminders_enabled: boolean;
  signature_reminders_enabled: boolean;
  invitation_reminders_enabled: boolean;
  document_reminders_enabled: boolean;
  subscription_reminders_enabled: boolean;
  external_signer_reminders_enabled: boolean;
  reminder_intervals_hours: number[];
  timezone: string;
}

export const DEFAULT_REMINDER_INTERVALS_HOURS = [0, 24, 72, 168];

export function normalizeReminderIntervals(raw?: unknown): number[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [...DEFAULT_REMINDER_INTERVALS_HOURS];
  }
  const clean = raw
    .map((v) => Math.max(0, Math.min(720, Math.round(Number(v)))))
    .filter((n) => !Number.isNaN(n));
  if (clean.length === 0) {
    return [...DEFAULT_REMINDER_INTERVALS_HOURS];
  }
  return Array.from(new Set(clean)).sort((a, b) => a - b);
}

/**
 * Computes the next reminder timestamp from the current stage index.
 * Default schedule: 0h (initial), +24h, +72h, then recurring every 7 days (168h).
 */
export function computeNextReminderAt(
  currentStageIndex: number,
  intervalsHours: number[] = DEFAULT_REMINDER_INTERVALS_HOURS,
  fromDate: Date = new Date(),
): Date {
  const schedule = normalizeReminderIntervals(intervalsHours);
  const nextStage = currentStageIndex + 1;
  const hoursDelta =
    nextStage < schedule.length
      ? schedule[nextStage]
      : schedule[schedule.length - 1] || 168;
  const safeHours = hoursDelta > 0 ? hoursDelta : 24;
  return new Date(fromDate.getTime() + safeHours * 3600 * 1000);
}

/**
 * Resolves effective user preferences with clear precedence:
 * User preference (when explicitly set) -> Company default -> Mandatory critical notice override.
 */
export function resolveEffectivePreferences(
  company: Partial<NotificationPreferenceSet> | null | undefined,
  user: Partial<NotificationPreferenceSet> | null | undefined,
  options?: { isMandatoryBillingOrSecurity?: boolean },
): NotificationPreferenceSet {
  const pick = (key: keyof NotificationPreferenceSet, fallback: boolean): boolean => {
    const uVal = user?.[key];
    if (typeof uVal === 'boolean') return uVal;
    const cVal = company?.[key];
    if (typeof cVal === 'boolean') return cVal;
    return fallback;
  };

  const resolved: NotificationPreferenceSet = {
    agreement_reminders_enabled: pick('agreement_reminders_enabled', true),
    signature_reminders_enabled: pick('signature_reminders_enabled', true),
    invitation_reminders_enabled: pick('invitation_reminders_enabled', true),
    document_reminders_enabled: pick('document_reminders_enabled', true),
    subscription_reminders_enabled: options?.isMandatoryBillingOrSecurity
      ? true
      : pick('subscription_reminders_enabled', true),
    external_signer_reminders_enabled:
      typeof company?.external_signer_reminders_enabled === 'boolean'
        ? company.external_signer_reminders_enabled
        : true,
    reminder_intervals_hours: normalizeReminderIntervals(company?.reminder_intervals_hours),
    timezone: (user?.timezone || company?.timezone || 'Asia/Kolkata').trim() || 'Asia/Kolkata',
  };

  return resolved;
}

export function formatPendingDuration(sinceIso: string | Date, now: Date = new Date()): string {
  const start = sinceIso instanceof Date ? sinceIso : new Date(sinceIso);
  if (Number.isNaN(start.getTime())) return 'Recently';
  const diffHours = Math.max(0, Math.floor((now.getTime() - start.getTime()) / 3_600_000));
  if (diffHours < 1) return 'Less than 1 hour';
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'}`;
  const days = Math.floor(diffHours / 24);
  return `${days} day${days === 1 ? '' : 's'}`;
}
