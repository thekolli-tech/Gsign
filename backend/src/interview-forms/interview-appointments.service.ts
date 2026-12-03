import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { EmailService } from '../notifications/email.service';

export interface InterviewParticipant {
  user_id?: string;
  name: string;
  email: string;
  role?: string;
}

export interface ScheduleInterviewInput {
  submission_id: string;
  title?: string;
  scheduled_start: string;
  duration_minutes: number;
  timezone?: string;
  interview_mode?: 'Video' | 'In-Person' | 'Phone';
  location_or_link?: string;
  interviewers: InterviewParticipant[];
  participants?: InterviewParticipant[];
  reminder_minutes_before?: number[];
  notes?: string;
  send_invitations?: boolean;
}

export interface RescheduleInterviewInput {
  scheduled_start: string;
  duration_minutes?: number;
  timezone?: string;
  interview_mode?: 'Video' | 'In-Person' | 'Phone';
  location_or_link?: string;
  notes?: string;
  send_notifications?: boolean;
}

@Injectable()
export class InterviewAppointmentsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InterviewAppointmentsService.name);
  private reminderTimer: NodeJS.Timeout | null = null;
  private isProcessingReminders = false;

  constructor(
    private readonly db: DatabaseService,
    private readonly emailService: EmailService,
  ) {}

  onModuleInit() {
    // On long-running Node servers (non-Vercel, non-test), poll every 5 minutes for due reminders.
    // On Vercel Serverless, Vercel Cron invokes /api/v1/notifications/cron/retry which calls processDueReminders().
    if (!process.env.VERCEL && process.env.NODE_ENV !== 'test') {
      this.reminderTimer = setInterval(() => {
        void this.processDueReminders().catch((err) =>
          this.logger.warn(`Background interview reminder sweep failed: ${err?.message || err}`),
        );
      }, 5 * 60 * 1000);
      this.reminderTimer.unref?.();
    }
  }

  onModuleDestroy() {
    if (this.reminderTimer) {
      clearInterval(this.reminderTimer);
      this.reminderTimer = null;
    }
  }

  private normalizeParticipants(list?: InterviewParticipant[]): InterviewParticipant[] {
    if (!Array.isArray(list)) return [];
    return list
      .map((p) => ({
        user_id: p.user_id || undefined,
        name: String(p.name || '').trim(),
        email: String(p.email || '').trim().toLowerCase(),
        role: p.role ? String(p.role).trim() : undefined,
      }))
      .filter((p) => p.name && p.email);
  }

  private formatLocalTime(isoDate: Date, timezone: string): string {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: timezone || 'Asia/Kolkata',
      }).format(isoDate);
    } catch {
      return isoDate.toISOString();
    }
  }

  private async checkConflicts(
    client: any,
    tenantId: string,
    submissionId: string,
    start: Date,
    end: Date,
    interviewerEmails: string[],
    excludeAppointmentId?: string,
  ) {
    const params: any[] = [tenantId, start.toISOString(), end.toISOString()];
    let excludeSql = '';
    if (excludeAppointmentId) {
      params.push(excludeAppointmentId);
      excludeSql = ` AND id <> $${params.length}::uuid`;
    }

    const activeOverlapRes = await client.query(
      `SELECT id, submission_id, candidate_name, interviewers_json, scheduled_start, scheduled_end
       FROM interview_appointments
       WHERE tenant_id = $1::uuid
         AND status IN ('Scheduled', 'Rescheduled')
         AND scheduled_start < $3::timestamptz
         AND scheduled_end > $2::timestamptz${excludeSql}`,
      params,
    );

    for (const row of activeOverlapRes.rows) {
      if (row.submission_id === submissionId) {
        throw new ConflictException(
          `Candidate ${row.candidate_name} already has an overlapping interview scheduled during this time.`,
        );
      }
      const existingEmails = new Set<string>(
        (Array.isArray(row.interviewers_json) ? row.interviewers_json : [])
          .map((i: any) => String(i?.email || '').toLowerCase())
          .filter(Boolean),
      );
      for (const email of interviewerEmails) {
        if (existingEmails.has(email.toLowerCase())) {
          throw new ConflictException(
            `Interviewer ${email} already has a conflicting interview scheduled during this time.`,
          );
        }
      }
    }
  }

  private async sendAppointmentEmails(
    tenantId: string,
    companyName: string,
    appt: any,
    actionLabel: string,
  ) {
    const formatted = this.formatLocalTime(new Date(appt.scheduled_start), appt.timezone);
    const recipients: Array<{ name: string; email: string }> = [];
    if (appt.candidate_email) {
      recipients.push({ name: appt.candidate_name, email: appt.candidate_email });
    }
    const interviewers = Array.isArray(appt.interviewers_json) ? appt.interviewers_json : [];
    const participants = Array.isArray(appt.participants_json) ? appt.participants_json : [];
    for (const p of [...interviewers, ...participants]) {
      if (p?.email && !recipients.some((r) => r.email.toLowerCase() === String(p.email).toLowerCase())) {
        recipients.push({ name: p.name || p.email, email: p.email });
      }
    }

    await Promise.all(
      recipients.map((r) =>
        this.emailService
          .sendNotification({
            tenantId,
            template: 'interview_appointment_update',
            to: r.email,
            payload: {
              companyName,
              recipientName: r.name,
              candidateName: appt.candidate_name,
              interviewTitle: appt.title,
              actionLabel,
              scheduledTimeText: formatted,
              durationMinutes: appt.duration_minutes,
              timezone: appt.timezone,
              interviewMode: appt.interview_mode,
              locationOrLink: appt.location_or_link || undefined,
              notes: appt.cancellation_reason || appt.notes || undefined,
            },
          })
          .catch(() => undefined),
      ),
    );
  }

  async listAppointments(
    tenantId: string,
    filters: { status?: string; submissionId?: string } = {},
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const params: any[] = [tenantId];
      const where: string[] = ['a.tenant_id = $1::uuid'];
      if (filters.status && filters.status !== 'all') {
        params.push(filters.status);
        where.push(`a.status = $${params.length}`);
      }
      if (filters.submissionId) {
        params.push(filters.submissionId);
        where.push(`a.submission_id = $${params.length}::uuid`);
      }

      const res = await client.query(
        `SELECT a.*, f.title AS form_title, s.submission_reference
         FROM interview_appointments a
         JOIN interview_forms f ON f.id = a.form_id
         JOIN interview_submissions s ON s.id = a.submission_id
         WHERE ${where.join(' AND ')}
         ORDER BY a.scheduled_start DESC`,
        params,
      );
      return res.rows;
    });
  }

  async getAppointmentHistory(tenantId: string, appointmentId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM interview_appointment_events
         WHERE tenant_id = $1::uuid AND appointment_id = $2::uuid
         ORDER BY created_at DESC`,
        [tenantId, appointmentId],
      );
      return res.rows;
    });
  }

  async scheduleAppointment(
    tenantId: string,
    user: { id?: string; email?: string; fullName?: string; role?: string },
    input: ScheduleInterviewInput,
  ) {
    if (!input.submission_id) {
      throw new BadRequestException('Candidate submission is required.');
    }
    const start = new Date(input.scheduled_start);
    if (Number.isNaN(start.getTime())) {
      throw new BadRequestException('Invalid scheduled_start date/time.');
    }
    const duration = Number(input.duration_minutes || 45);
    if (!Number.isFinite(duration) || duration < 5 || duration > 480) {
      throw new BadRequestException('Duration must be between 5 and 480 minutes.');
    }
    const end = new Date(start.getTime() + duration * 60 * 1000);
    const timezone = input.timezone?.trim() || 'Asia/Kolkata';
    const mode = ['Video', 'In-Person', 'Phone'].includes(input.interview_mode || '')
      ? (input.interview_mode as 'Video' | 'In-Person' | 'Phone')
      : 'Video';
    const interviewers = this.normalizeParticipants(input.interviewers);
    if (interviewers.length === 0) {
      throw new BadRequestException('At least one interviewer with name and email is required.');
    }
    const participants = this.normalizeParticipants(input.participants);
    const reminders = Array.isArray(input.reminder_minutes_before) && input.reminder_minutes_before.length > 0
      ? input.reminder_minutes_before.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
      : [1440, 60];

    const { appt, companyName } = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const subRes = await client.query(
        `SELECT s.*, f.title AS form_title, f.company_name
         FROM interview_submissions s
         JOIN interview_forms f ON f.id = s.form_id
         WHERE s.tenant_id = $1::uuid AND s.id = $2::uuid
         LIMIT 1`,
        [tenantId, input.submission_id],
      );
      if (subRes.rows.length === 0) {
        throw new NotFoundException('Candidate interview submission not found.');
      }
      const sub = subRes.rows[0];

      await this.checkConflicts(
        client,
        tenantId,
        sub.id,
        start,
        end,
        interviewers.map((i) => i.email),
      );

      const title =
        input.title?.trim() ||
        `${sub.position_applied || sub.form_title} — Interview with ${sub.candidate_name}`;

      const insertRes = await client.query(
        `INSERT INTO interview_appointments (
           tenant_id, submission_id, form_id, candidate_name, candidate_email,
           position_applied, title, scheduled_start, scheduled_end, duration_minutes,
           timezone, interview_mode, location_or_link, interviewers_json, participants_json,
           reminder_minutes_before, status, notes, created_by
         ) VALUES (
           $1::uuid, $2::uuid, $3::uuid, $4, $5,
           $6, $7, $8::timestamptz, $9::timestamptz, $10,
           $11, $12, $13, $14::jsonb, $15::jsonb,
           $16::integer[], 'Scheduled', $17, $18::uuid
         )
         RETURNING *`,
        [
          tenantId,
          sub.id,
          sub.form_id,
          sub.candidate_name,
          sub.candidate_email || null,
          sub.position_applied || null,
          title,
          start.toISOString(),
          end.toISOString(),
          duration,
          timezone,
          mode,
          input.location_or_link?.trim() || null,
          JSON.stringify(interviewers),
          JSON.stringify(participants),
          reminders,
          input.notes?.trim() || '',
          user?.id || null,
        ],
      );
      const created = insertRes.rows[0];

      await client.query(
        `UPDATE interview_submissions
         SET status = 'Interview Scheduled', updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid AND status IN ('New', 'Reviewing', 'Shortlisted')`,
        [tenantId, sub.id],
      );

      await client.query(
        `INSERT INTO interview_appointment_events (tenant_id, appointment_id, event_type, actor_id, actor_email, details_json)
         VALUES ($1::uuid, $2::uuid, 'scheduled', $3::uuid, $4, $5::jsonb)`,
        [
          tenantId,
          created.id,
          user?.id || null,
          user?.email || null,
          JSON.stringify({
            scheduled_start: created.scheduled_start,
            duration_minutes: duration,
            timezone,
            interview_mode: mode,
            interviewers: interviewers.map((i) => i.email),
          }),
        ],
      );

      return { appt: created, companyName: sub.company_name || 'GSIGN Workspace' };
    });

    if (input.send_invitations !== false) {
      await this.sendAppointmentEmails(tenantId, companyName, appt, 'Scheduled');
    }

    return appt;
  }

  async rescheduleAppointment(
    tenantId: string,
    user: { id?: string; email?: string },
    appointmentId: string,
    input: RescheduleInterviewInput,
  ) {
    const start = new Date(input.scheduled_start);
    if (Number.isNaN(start.getTime())) {
      throw new BadRequestException('Invalid scheduled_start date/time.');
    }

    const { appt, companyName } = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT a.*, f.company_name
         FROM interview_appointments a
         JOIN interview_forms f ON f.id = a.form_id
         WHERE a.tenant_id = $1::uuid AND a.id = $2::uuid
         LIMIT 1`,
        [tenantId, appointmentId],
      );
      if (existingRes.rows.length === 0) {
        throw new NotFoundException('Interview appointment not found.');
      }
      const existing = existingRes.rows[0];
      if (existing.status === 'Cancelled' || existing.status === 'Completed') {
        throw new BadRequestException(`Cannot reschedule a ${existing.status.toLowerCase()} interview.`);
      }

      const duration = Number(input.duration_minutes || existing.duration_minutes);
      const end = new Date(start.getTime() + duration * 60 * 1000);
      const timezone = input.timezone?.trim() || existing.timezone;
      const mode = input.interview_mode || existing.interview_mode;
      const interviewers = Array.isArray(existing.interviewers_json) ? existing.interviewers_json : [];

      await this.checkConflicts(
        client,
        tenantId,
        existing.submission_id,
        start,
        end,
        interviewers.map((i: any) => String(i?.email || '')).filter(Boolean),
        appointmentId,
      );

      const updRes = await client.query(
        `UPDATE interview_appointments
         SET scheduled_start = $3::timestamptz,
             scheduled_end = $4::timestamptz,
             duration_minutes = $5,
             timezone = $6,
             interview_mode = $7,
             location_or_link = COALESCE($8, location_or_link),
             notes = COALESCE($9, notes),
             status = 'Rescheduled',
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [
          tenantId,
          appointmentId,
          start.toISOString(),
          end.toISOString(),
          duration,
          timezone,
          mode,
          input.location_or_link !== undefined ? input.location_or_link : null,
          input.notes !== undefined ? input.notes : null,
        ],
      );

      await client.query(
        `INSERT INTO interview_appointment_events (tenant_id, appointment_id, event_type, actor_id, actor_email, details_json)
         VALUES ($1::uuid, $2::uuid, 'rescheduled', $3::uuid, $4, $5::jsonb)`,
        [
          tenantId,
          appointmentId,
          user?.id || null,
          user?.email || null,
          JSON.stringify({
            previous_start: existing.scheduled_start,
            new_start: start.toISOString(),
            duration_minutes: duration,
            timezone,
          }),
        ],
      );

      return { appt: updRes.rows[0], companyName: existing.company_name || 'GSIGN Workspace' };
    });

    if (input.send_notifications !== false) {
      await this.sendAppointmentEmails(tenantId, companyName, appt, 'Rescheduled');
    }

    return appt;
  }

  async cancelAppointment(
    tenantId: string,
    user: { id?: string; email?: string },
    appointmentId: string,
    reason?: string,
  ) {
    const { appt, companyName } = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT a.*, f.company_name
         FROM interview_appointments a
         JOIN interview_forms f ON f.id = a.form_id
         WHERE a.tenant_id = $1::uuid AND a.id = $2::uuid
         LIMIT 1`,
        [tenantId, appointmentId],
      );
      if (existingRes.rows.length === 0) {
        throw new NotFoundException('Interview appointment not found.');
      }
      const existing = existingRes.rows[0];
      const updRes = await client.query(
        `UPDATE interview_appointments
         SET status = 'Cancelled',
             cancellation_reason = $3,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [tenantId, appointmentId, reason?.trim() || null],
      );
      await client.query(
        `INSERT INTO interview_appointment_events (tenant_id, appointment_id, event_type, actor_id, actor_email, details_json)
         VALUES ($1::uuid, $2::uuid, 'cancelled', $3::uuid, $4, $5::jsonb)`,
        [tenantId, appointmentId, user?.id || null, user?.email || null, JSON.stringify({ reason: reason || '' })],
      );
      return { appt: updRes.rows[0], companyName: existing.company_name || 'GSIGN Workspace' };
    });

    await this.sendAppointmentEmails(tenantId, companyName, appt, 'Cancelled');
    return appt;
  }

  async completeAppointment(
    tenantId: string,
    user: { id?: string; email?: string },
    appointmentId: string,
    notes?: string,
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const updRes = await client.query(
        `UPDATE interview_appointments
         SET status = 'Completed',
             notes = CASE WHEN $3::text <> '' THEN $3::text ELSE notes END,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [tenantId, appointmentId, notes?.trim() || ''],
      );
      if (updRes.rows.length === 0) {
        throw new NotFoundException('Interview appointment not found.');
      }
      await client.query(
        `INSERT INTO interview_appointment_events (tenant_id, appointment_id, event_type, actor_id, actor_email, details_json)
         VALUES ($1::uuid, $2::uuid, 'completed', $3::uuid, $4, $5::jsonb)`,
        [tenantId, appointmentId, user?.id || null, user?.email || null, JSON.stringify({ notes: notes || '' })],
      );
      return updRes.rows[0];
    });
  }

  async sendReminder(
    tenantId: string,
    user: { id?: string; email?: string },
    appointmentId: string,
  ) {
    const { appt, companyName } = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT a.*, f.company_name
         FROM interview_appointments a
         JOIN interview_forms f ON f.id = a.form_id
         WHERE a.tenant_id = $1::uuid AND a.id = $2::uuid
         LIMIT 1`,
        [tenantId, appointmentId],
      );
      if (existingRes.rows.length === 0) {
        throw new NotFoundException('Interview appointment not found.');
      }
      const existing = existingRes.rows[0];
      if (existing.status === 'Cancelled' || existing.status === 'Completed') {
        throw new BadRequestException(`Cannot send reminders for a ${existing.status.toLowerCase()} interview.`);
      }
      const sentAt = new Date().toISOString();
      const updRes = await client.query(
        `UPDATE interview_appointments
         SET reminders_sent_json = COALESCE(reminders_sent_json, '{}'::jsonb) || $3::jsonb,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [tenantId, appointmentId, JSON.stringify({ last_manual_reminder_at: sentAt })],
      );
      await client.query(
        `INSERT INTO interview_appointment_events (tenant_id, appointment_id, event_type, actor_id, actor_email, details_json)
         VALUES ($1::uuid, $2::uuid, 'reminder_sent', $3::uuid, $4, $5::jsonb)`,
        [tenantId, appointmentId, user?.id || null, user?.email || null, JSON.stringify({ sent_at: sentAt })],
      );
      return { appt: updRes.rows[0], companyName: existing.company_name || 'GSIGN Workspace' };
    });

    await this.sendAppointmentEmails(tenantId, companyName, appt, 'Reminder');
    return { sent: true, appointment: appt };
  }

  /**
   * Automated background sweep for upcoming Scheduled/Rescheduled interviews.
   * Safe for concurrent/repeated calls, restarts, and serverless cron invocation.
   */
  async processDueReminders(
    now: Date = new Date(),
    limit = 100,
  ): Promise<{
    appointments_scanned: number;
    reminders_due: number;
    reminders_sent: number;
    reminders_failed: number;
    reminders_skipped_already_sent: number;
  }> {
    if (this.isProcessingReminders) {
      return {
        appointments_scanned: 0,
        reminders_due: 0,
        reminders_sent: 0,
        reminders_failed: 0,
        reminders_skipped_already_sent: 0,
      };
    }
    this.isProcessingReminders = true;
    let appointments_scanned = 0;
    let reminders_due = 0;
    let reminders_sent = 0;
    let reminders_failed = 0;
    let reminders_skipped_already_sent = 0;

    try {
      const lookahead = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);
      const candidates = await this.db.executeAsSuperAdmin(async (client) => {
        const res = await client.query(
          `SELECT id, tenant_id
           FROM interview_appointments
           WHERE status IN ('Scheduled', 'Rescheduled')
             AND scheduled_start > $1::timestamptz
             AND scheduled_start <= $2::timestamptz
           ORDER BY scheduled_start ASC
           LIMIT $3`,
          [now.toISOString(), lookahead.toISOString(), limit],
        );
        return res.rows as Array<{ id: string; tenant_id: string }>;
      });

      appointments_scanned = candidates.length;
      for (const item of candidates) {
        const outcome = await this.processAppointmentReminders(
          item.tenant_id,
          item.id,
          now,
        );
        reminders_due += outcome.due;
        reminders_sent += outcome.sent;
        reminders_failed += outcome.failed;
        reminders_skipped_already_sent += outcome.skipped;
      }
    } finally {
      this.isProcessingReminders = false;
    }

    return {
      appointments_scanned,
      reminders_due,
      reminders_sent,
      reminders_failed,
      reminders_skipped_already_sent,
    };
  }

  async processAppointmentReminders(
    tenantId: string,
    appointmentId: string,
    now: Date = new Date(),
  ): Promise<{ due: number; sent: number; failed: number; skipped: number }> {
    const MAX_ATTEMPTS = 3;
    let due = 0;
    let sent = 0;
    let failed = 0;
    let skipped = 0;

    await this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT a.*, f.company_name
         FROM interview_appointments a
         JOIN interview_forms f ON f.id = a.form_id
         WHERE a.tenant_id = $1::uuid AND a.id = $2::uuid
         LIMIT 1`,
        [tenantId, appointmentId],
      );
      if (res.rows.length === 0) {
        return;
      }
      const appt = res.rows[0];
      if (!['Scheduled', 'Rescheduled'].includes(appt.status)) {
        return;
      }

      const startDate = new Date(appt.scheduled_start);
      const startMs = startDate.getTime();
      const nowMs = now.getTime();
      if (Number.isNaN(startMs) || nowMs >= startMs) {
        return;
      }

      const leadMinutesList: number[] =
        Array.isArray(appt.reminder_minutes_before) && appt.reminder_minutes_before.length > 0
          ? appt.reminder_minutes_before.map((n: any) => Number(n)).filter((n: number) => Number.isFinite(n) && n > 0)
          : [1440, 60];

      const state =
        appt.reminders_sent_json && typeof appt.reminders_sent_json === 'object'
          ? { ...appt.reminders_sent_json }
          : {};
      const slots: Record<string, any> =
        state.slots && typeof state.slots === 'object' ? { ...state.slots } : {};

      const recipients: Array<{ name: string; email: string }> = [];
      if (appt.candidate_email) {
        recipients.push({
          name: appt.candidate_name,
          email: String(appt.candidate_email).trim().toLowerCase(),
        });
      }
      const interviewers = Array.isArray(appt.interviewers_json) ? appt.interviewers_json : [];
      const participants = Array.isArray(appt.participants_json) ? appt.participants_json : [];
      for (const p of [...interviewers, ...participants]) {
        const email = String(p?.email || '').trim().toLowerCase();
        if (email && !recipients.some((r) => r.email === email)) {
          recipients.push({ name: p.name || email, email });
        }
      }

      const formattedTime = this.formatLocalTime(startDate, appt.timezone);
      let stateChanged = false;

      for (const leadMin of leadMinutesList) {
        const triggerMs = startMs - leadMin * 60 * 1000;
        if (nowMs < triggerMs) {
          continue;
        }

        const slotKey = `${startDate.toISOString()}@${leadMin}m`;
        const prevSlot = slots[slotKey] || { status: 'pending', attempts: 0, recipients: {} };
        if (prevSlot.status === 'sent' || (prevSlot.attempts || 0) >= MAX_ATTEMPTS) {
          skipped += 1;
          continue;
        }

        due += 1;
        const nextRecipients: Record<string, any> = { ...(prevSlot.recipients || {}) };
        let slotSentCount = 0;
        let slotFailCount = 0;

        for (const recipient of recipients) {
          if (nextRecipients[recipient.email]?.status === 'sent') {
            slotSentCount += 1;
            continue;
          }

          const idempotencyKey = `interview-rem:${tenantId}:${appt.id}:${slotKey}:${recipient.email}`;
          try {
            const delivery = await this.emailService.sendNotification({
              tenantId,
              template: 'interview_appointment_update',
              to: recipient.email,
              idempotencyKey,
              payload: {
                companyName: appt.company_name || 'GSIGN Workspace',
                recipientName: recipient.name,
                candidateName: appt.candidate_name,
                interviewTitle: appt.title,
                actionLabel: 'Reminder',
                scheduledTimeText: formattedTime,
                durationMinutes: appt.duration_minutes,
                timezone: appt.timezone,
                interviewMode: appt.interview_mode,
                locationOrLink: appt.location_or_link || undefined,
                notes: appt.notes || undefined,
              },
            });

            if (delivery?.delivered || delivery?.deduplicated) {
              nextRecipients[recipient.email] = {
                status: 'sent',
                sent_at: now.toISOString(),
                message_id: delivery.messageId || null,
              };
              slotSentCount += 1;
              sent += 1;
            } else {
              nextRecipients[recipient.email] = {
                status: 'failed',
                error: delivery?.errorCode || delivery?.deliveryStatus || 'DELIVERY_FAILED',
                last_error_at: now.toISOString(),
              };
              slotFailCount += 1;
              failed += 1;
            }
          } catch (err: any) {
            nextRecipients[recipient.email] = {
              status: 'failed',
              error: err?.message || 'EMAIL_ERROR',
              last_error_at: now.toISOString(),
            };
            slotFailCount += 1;
            failed += 1;
          }
        }

        const attempts = (prevSlot.attempts || 0) + 1;
        const slotStatus =
          slotFailCount === 0
            ? 'sent'
            : slotSentCount > 0
              ? 'partial'
              : 'failed';

        slots[slotKey] = {
          status: slotStatus,
          attempts,
          last_attempt_at: now.toISOString(),
          sent_at: slotStatus === 'sent' ? now.toISOString() : prevSlot.sent_at || null,
          recipients: nextRecipients,
        };
        stateChanged = true;

        const eventType =
          slotStatus === 'sent'
            ? 'reminder_sent'
            : slotStatus === 'partial'
              ? 'reminder_partial'
              : 'reminder_failed';

        await client.query(
          `INSERT INTO interview_appointment_events (tenant_id, appointment_id, event_type, details_json)
           VALUES ($1::uuid, $2::uuid, $3, $4::jsonb)`,
          [
            tenantId,
            appt.id,
            eventType,
            JSON.stringify({
              slot: slotKey,
              lead_minutes: leadMin,
              attempts,
              sent_count: slotSentCount,
              failed_count: slotFailCount,
            }),
          ],
        );
      }

      if (stateChanged) {
        state.slots = slots;
        state.last_auto_sweep_at = now.toISOString();
        await client.query(
          `UPDATE interview_appointments
           SET reminders_sent_json = $3::jsonb,
               updated_at = NOW()
           WHERE tenant_id = $1::uuid AND id = $2::uuid`,
          [tenantId, appt.id, JSON.stringify(state)],
        );
      }
    });

    return { due, sent, failed, skipped };
  }
}
