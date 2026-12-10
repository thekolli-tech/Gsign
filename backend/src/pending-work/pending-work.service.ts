import { BadRequestException, Injectable, Logger, Optional } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { EmailService } from '../notifications/email.service';
import {
  computeNextReminderAt,
  formatPendingDuration,
  normalizeReminderIntervals,
  PendingTaskCategory,
  resolveEffectivePreferences,
} from './pending-work.types';

export interface DetectedPendingTask {
  category: PendingTaskCategory;
  task_type: string;
  task_id: string;
  reference: string;
  title: string;
  description: string;
  next_action: string;
  target_view: string;
  is_overdue: boolean;
  is_mandatory_notice?: boolean;
  pending_since: string;
  owner_user_id?: string | null;
  recipient_emails?: Array<{ scope: string; email: string; name: string; userId?: string | null; signingUrl?: string }>;
}

@Injectable()
export class PendingWorkService {
  private readonly logger = new Logger(PendingWorkService.name);

  constructor(
    @Optional() private readonly db?: DatabaseService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  private getAppBaseUrl(): string {
    return (process.env.APP_URL || 'https://www.gsign.in').replace(/\/+$/, '');
  }

  async getPreferences(tenantId: string, userId?: string | null) {
    if (!this.db) {
      return {
        company: resolveEffectivePreferences(null, null),
        user: null,
        effective: resolveEffectivePreferences(null, null),
      };
    }

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const compRes = await client.query(
        `SELECT * FROM tenant_notification_preferences WHERE tenant_id = $1::uuid LIMIT 1`,
        [tenantId],
      );
      const companyRow = compRes.rows[0] || null;

      let userRow: any = null;
      if (userId) {
        const userRes = await client.query(
          `SELECT * FROM user_notification_preferences WHERE tenant_id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
          [tenantId, userId],
        );
        userRow = userRes.rows[0] || null;
      }

      return {
        company: resolveEffectivePreferences(companyRow, null),
        user: userRow,
        effective: resolveEffectivePreferences(companyRow, userRow),
      };
    });
  }

  async updateTenantPreferences(
    tenantId: string,
    userId: string | null,
    dto: {
      agreement_reminders_enabled?: boolean;
      signature_reminders_enabled?: boolean;
      invitation_reminders_enabled?: boolean;
      document_reminders_enabled?: boolean;
      subscription_reminders_enabled?: boolean;
      external_signer_reminders_enabled?: boolean;
      reminder_intervals_hours?: number[];
      timezone?: string;
    },
  ) {
    if (!this.db) throw new BadRequestException('Database unavailable.');
    const current = await this.getPreferences(tenantId, userId);
    const merged = {
      agreement_reminders_enabled:
        dto.agreement_reminders_enabled ?? current.company.agreement_reminders_enabled,
      signature_reminders_enabled:
        dto.signature_reminders_enabled ?? current.company.signature_reminders_enabled,
      invitation_reminders_enabled:
        dto.invitation_reminders_enabled ?? current.company.invitation_reminders_enabled,
      document_reminders_enabled:
        dto.document_reminders_enabled ?? current.company.document_reminders_enabled,
      subscription_reminders_enabled:
        dto.subscription_reminders_enabled ?? current.company.subscription_reminders_enabled,
      external_signer_reminders_enabled:
        dto.external_signer_reminders_enabled ?? current.company.external_signer_reminders_enabled,
      reminder_intervals_hours: dto.reminder_intervals_hours
        ? normalizeReminderIntervals(dto.reminder_intervals_hours)
        : current.company.reminder_intervals_hours,
      timezone: (dto.timezone || current.company.timezone || 'Asia/Kolkata').trim().slice(0, 64),
    };

    await this.db.executeWithTenantContext(tenantId, async (client) => {
      await client.query(
        `INSERT INTO tenant_notification_preferences (
           tenant_id, agreement_reminders_enabled, signature_reminders_enabled,
           invitation_reminders_enabled, document_reminders_enabled,
           subscription_reminders_enabled, external_signer_reminders_enabled,
           reminder_intervals_hours, timezone, updated_by, updated_at
         ) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8::int[], $9, $10, NOW())
         ON CONFLICT (tenant_id) DO UPDATE SET
           agreement_reminders_enabled = EXCLUDED.agreement_reminders_enabled,
           signature_reminders_enabled = EXCLUDED.signature_reminders_enabled,
           invitation_reminders_enabled = EXCLUDED.invitation_reminders_enabled,
           document_reminders_enabled = EXCLUDED.document_reminders_enabled,
           subscription_reminders_enabled = EXCLUDED.subscription_reminders_enabled,
           external_signer_reminders_enabled = EXCLUDED.external_signer_reminders_enabled,
           reminder_intervals_hours = EXCLUDED.reminder_intervals_hours,
           timezone = EXCLUDED.timezone,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
        [
          tenantId,
          merged.agreement_reminders_enabled,
          merged.signature_reminders_enabled,
          merged.invitation_reminders_enabled,
          merged.document_reminders_enabled,
          merged.subscription_reminders_enabled,
          merged.external_signer_reminders_enabled,
          merged.reminder_intervals_hours,
          merged.timezone,
          userId,
        ],
      );
    });

    return this.getPreferences(tenantId, userId);
  }

  async updateUserPreferences(
    tenantId: string,
    userId: string,
    dto: {
      agreement_reminders_enabled?: boolean | null;
      signature_reminders_enabled?: boolean | null;
      invitation_reminders_enabled?: boolean | null;
      document_reminders_enabled?: boolean | null;
      subscription_reminders_enabled?: boolean | null;
      timezone?: string | null;
    },
  ) {
    if (!this.db) throw new BadRequestException('Database unavailable.');
    await this.db.executeWithTenantContext(tenantId, async (client) => {
      await client.query(
        `INSERT INTO user_notification_preferences (
           tenant_id, user_id, agreement_reminders_enabled, signature_reminders_enabled,
           invitation_reminders_enabled, document_reminders_enabled,
           subscription_reminders_enabled, timezone, updated_at
         ) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, NOW())
         ON CONFLICT (tenant_id, user_id) DO UPDATE SET
           agreement_reminders_enabled = COALESCE($3, user_notification_preferences.agreement_reminders_enabled),
           signature_reminders_enabled = COALESCE($4, user_notification_preferences.signature_reminders_enabled),
           invitation_reminders_enabled = COALESCE($5, user_notification_preferences.invitation_reminders_enabled),
           document_reminders_enabled = COALESCE($6, user_notification_preferences.document_reminders_enabled),
           subscription_reminders_enabled = COALESCE($7, user_notification_preferences.subscription_reminders_enabled),
           timezone = COALESCE($8, user_notification_preferences.timezone),
           updated_at = NOW()`,
        [
          tenantId,
          userId,
          dto.agreement_reminders_enabled ?? null,
          dto.signature_reminders_enabled ?? null,
          dto.invitation_reminders_enabled ?? null,
          dto.document_reminders_enabled ?? null,
          dto.subscription_reminders_enabled ?? null,
          dto.timezone ?? null,
        ],
      );
    });

    return this.getPreferences(tenantId, userId);
  }

  async detectTenantPendingTasks(tenantId: string): Promise<DetectedPendingTask[]> {
    if (!this.db) return [];
    const now = new Date();

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const tasks: DetectedPendingTask[] = [];

      // 1. Actionable Agreements (Draft, Awaiting OTP, Awaiting signature, Partially signed, Finalizing)
      const agRes = await client.query(
        `SELECT id, agreement_number, template_type, department, status,
                created_by, created_at, updated_at, expires_at
         FROM agreements
         WHERE tenant_id = $1::uuid
           AND status IN ('Draft', 'Awaiting OTP', 'Awaiting signature', 'Partially signed', 'Finalizing')
         ORDER BY created_at ASC`,
        [tenantId],
      );
      for (const ag of agRes.rows) {
        const isOverdue =
          Boolean(ag.expires_at && new Date(ag.expires_at) < now) ||
          now.getTime() - new Date(ag.updated_at || ag.created_at).getTime() > 72 * 3_600_000;
        const isDraft = ag.status === 'Draft';
        const isSignature = ag.status === 'Awaiting OTP' || ag.status === 'Awaiting signature' || ag.status === 'Partially signed';
        tasks.push({
          category: isSignature ? 'signature' : 'agreement',
          task_type: isDraft
            ? 'draft_unsent'
            : isOverdue
              ? 'overdue_agreement'
              : ag.status === 'Finalizing'
                ? 'agreement_company_action'
                : 'awaiting_signature',
          task_id: ag.id,
          reference: ag.agreement_number,
          title: `${ag.template_type} (${ag.agreement_number})`,
          description: isDraft
            ? `Draft ${ag.template_type} has not been dispatched for signing.`
            : ag.status === 'Finalizing'
              ? `All signatures collected; final PDF package awaiting completion.`
              : `Agreement is currently in '${ag.status}' state.`,
          next_action: isDraft ? 'Review and send for signing' : 'Review agreement status',
          target_view: 'agreements',
          is_overdue: isOverdue,
          pending_since: new Date(ag.updated_at || ag.created_at).toISOString(),
          owner_user_id: ag.created_by || null,
        });
      }

      // 2. Pending Employee Invitations
      const invRes = await client.query(
        `SELECT id, email, department, created_at, expires_at
         FROM invitations
         WHERE tenant_id = $1::uuid
           AND accepted_at IS NULL
           AND expires_at > NOW()
         ORDER BY created_at ASC`,
        [tenantId],
      );
      for (const inv of invRes.rows) {
        const isOverdue = now.getTime() - new Date(inv.created_at).getTime() > 72 * 3_600_000;
        tasks.push({
          category: 'invitation',
          task_type: 'pending_invitation',
          task_id: inv.id,
          reference: inv.department || 'Team Invite',
          title: `Pending Team Invitation (${inv.department || 'Staff'})`,
          description: `Workspace invitation awaiting acceptance.`,
          next_action: 'Follow up or resend team invitation',
          target_view: 'team_roles',
          is_overdue: isOverdue,
          pending_since: new Date(inv.created_at).toISOString(),
        });
      }

      // 3. Failed or Incomplete Document Finalizations
      const docRes = await client.query(
        `SELECT sf.id, sf.agreement_id, sf.status, sf.last_error, sf.created_at, a.agreement_number
         FROM signing_finalizations sf
         JOIN agreements a ON a.id = sf.agreement_id
         WHERE sf.tenant_id = $1::uuid
           AND sf.status IN ('FAILED', 'IN_PROGRESS')
         ORDER BY sf.created_at ASC`,
        [tenantId],
      );
      for (const doc of docRes.rows) {
        tasks.push({
          category: 'document',
          task_type: 'failed_document_processing',
          task_id: doc.id,
          reference: doc.agreement_number,
          title: `Document Finalization (${doc.agreement_number})`,
          description:
            doc.status === 'FAILED'
              ? 'Final signed PDF generation failed and requires retry.'
              : 'Document finalization is incomplete.',
          next_action: 'Retry document finalization',
          target_view: 'agreements',
          is_overdue: true,
          pending_since: new Date(doc.created_at).toISOString(),
        });
      }

      // 4. Subscriptions (Upcoming renewal within 7 days, PAST_DUE, or EXPIRED)
      const subRes = await client.query(
        `SELECT ts.id, ts.status, ts.current_period_end, ts.updated_at, p.name AS plan_name
         FROM tenant_subscriptions ts
         JOIN subscription_plans p ON p.id = ts.plan_id
         WHERE ts.tenant_id = $1::uuid
         LIMIT 1`,
        [tenantId],
      );
      if (subRes.rows.length > 0) {
        const sub = subRes.rows[0];
        const endAt = sub.current_period_end ? new Date(sub.current_period_end) : null;
        const sevenDaysAhead = new Date(now.getTime() + 7 * 86_400_000);
        if (sub.status === 'EXPIRED' || sub.status === 'PAST_DUE') {
          tasks.push({
            category: 'subscription',
            task_type: sub.status === 'EXPIRED' ? 'expired_subscription' : 'failed_renewal',
            task_id: sub.id,
            reference: sub.plan_name,
            title: `${sub.plan_name} Subscription (${sub.status})`,
            description: 'Workspace subscription requires renewal to maintain uninterrupted access.',
            next_action: 'Renew workspace subscription',
            target_view: 'subscription',
            is_overdue: true,
            is_mandatory_notice: true,
            pending_since: new Date(sub.updated_at || now).toISOString(),
          });
        } else if (sub.status === 'ACTIVE' && endAt && endAt <= sevenDaysAhead && endAt > now) {
          tasks.push({
            category: 'subscription',
            task_type: 'upcoming_renewal',
            task_id: sub.id,
            reference: sub.plan_name,
            title: `Upcoming ${sub.plan_name} Renewal`,
            description: `Subscription period ends on ${endAt.toISOString().slice(0, 10)}.`,
            next_action: 'Confirm upcoming renewal billing',
            target_view: 'subscription',
            is_overdue: false,
            is_mandatory_notice: true,
            pending_since: new Date(sub.updated_at || now).toISOString(),
          });
        }
      }

      // 6. HR Onboarding, Probation, Expiring Vault Documents & Operational Tasks
      try {
        const regRes = await client.query(
          `SELECT to_regclass('public.employee_onboardings') AS has_onb,
                  to_regclass('public.operational_tasks') AS has_ops,
                  to_regclass('public.vault_documents') AS has_vault`,
        );
        const reg = regRes.rows[0] || {};
        if (reg.has_onb) {
          const onbRes = await client.query(
            `SELECT o.id, o.status, o.updated_at, e.full_name, e.employee_code
             FROM employee_onboardings o
             JOIN employee_records e ON e.id = o.employee_id
             WHERE o.tenant_id = $1::uuid
               AND o.status IN ('Awaiting Documents', 'Awaiting Verification', 'Ready to Join')
             ORDER BY o.updated_at ASC
             LIMIT 20`,
            [tenantId],
          );
          for (const onb of onbRes.rows) {
            tasks.push({
              category: 'onboarding' as any,
              task_type: 'onboarding_pending' as any,
              task_id: onb.id,
              reference: onb.employee_code,
              title: `Onboarding: ${onb.full_name} (${onb.status})`,
              description: `Employee onboarding is in '${onb.status}' stage.`,
              next_action: 'Review onboarding progress',
              target_view: 'onboarding',
              is_overdue: false,
              pending_since: new Date(onb.updated_at || now).toISOString(),
            });
          }

          const probRes = await client.query(
            `SELECT id, employee_code, full_name, probation_end_date
             FROM employee_records
             WHERE tenant_id = $1::uuid
               AND employment_status <> 'Archived'
               AND probation_end_date IS NOT NULL
               AND probation_status IN ('Not Started', 'In Progress', 'Extended')
               AND probation_end_date <= (CURRENT_DATE + INTERVAL '14 days')
             LIMIT 20`,
            [tenantId],
          );
          for (const emp of probRes.rows) {
            tasks.push({
              category: 'probation' as any,
              task_type: 'probation_review' as any,
              task_id: emp.id,
              reference: emp.employee_code,
              title: `Probation Review: ${emp.full_name}`,
              description: `Probation period ends on ${String(emp.probation_end_date).slice(0, 10)}.`,
              next_action: 'Complete probation review',
              target_view: 'operations',
              is_overdue: new Date(emp.probation_end_date) < now,
              pending_since: new Date(emp.probation_end_date).toISOString(),
            });
          }
        }
        if (reg.has_vault) {
          const expRes = await client.query(
            `SELECT id, title, category, expiry_date
             FROM vault_documents
             WHERE tenant_id = $1::uuid
               AND deleted_at IS NULL
               AND expiry_date IS NOT NULL
               AND expiry_date <= (CURRENT_DATE + INTERVAL '30 days')
             LIMIT 20`,
            [tenantId],
          );
          for (const doc of expRes.rows) {
            tasks.push({
              category: 'vault' as any,
              task_type: 'document_expiring' as any,
              task_id: doc.id,
              reference: doc.category,
              title: `Expiring Document: ${doc.title}`,
              description: `${doc.category} expires on ${String(doc.expiry_date).slice(0, 10)}.`,
              next_action: 'Request renewed document',
              target_view: 'vault',
              is_overdue: new Date(doc.expiry_date) < now,
              pending_since: new Date(doc.expiry_date).toISOString(),
            });
          }
        }
        if (reg.has_ops) {
          const opsRes = await client.query(
            `SELECT id, title, priority, due_date, created_at
             FROM operational_tasks
             WHERE tenant_id = $1::uuid
               AND status IN ('open', 'in_progress')
               AND due_date IS NOT NULL
               AND due_date <= (CURRENT_DATE + INTERVAL '3 days')
             LIMIT 20`,
            [tenantId],
          );
          for (const op of opsRes.rows) {
            tasks.push({
              category: 'operations' as any,
              task_type: 'operational_task' as any,
              task_id: op.id,
              reference: op.priority,
              title: `Ops Task: ${op.title}`,
              description: `Operational task due on ${String(op.due_date).slice(0, 10)}.`,
              next_action: 'Update task in Operations',
              target_view: 'operations',
              is_overdue: new Date(op.due_date) < now,
              pending_since: new Date(op.created_at || now).toISOString(),
            });
          }
        }
      } catch {
        // Ignore if optional HR tables are absent in isolated unit-test mocks
      }

      return tasks;
    });
  }

  async getPendingWorkSummary(tenantId: string) {
    const tasks = await this.detectTenantPendingTasks(tenantId);
    const reminderMeta = this.db
      ? await this.db.executeWithTenantContext(tenantId, async (client) => {
          const res = await client.query(
            `SELECT MAX(last_reminded_at) AS last_reminded_at,
                    MIN(next_reminder_at) FILTER (WHERE status = 'active') AS next_reminder_at
             FROM pending_work_reminders
             WHERE tenant_id = $1::uuid`,
            [tenantId],
          );
          return res.rows[0] || {};
        })
      : {};

    return {
      counts: {
        total: tasks.length,
        pending_agreements: tasks.filter((t) => t.category === 'agreement').length,
        awaiting_signatures: tasks.filter((t) => t.category === 'signature').length,
        pending_invitations: tasks.filter((t) => t.category === 'invitation').length,
        failed_documents: tasks.filter((t) => t.category === 'document').length,
        subscription_actions: tasks.filter((t) => t.category === 'subscription').length,
        overdue: tasks.filter((t) => t.is_overdue).length,
      },
      last_reminder_sent: reminderMeta.last_reminded_at || null,
      next_reminder_scheduled: reminderMeta.next_reminder_at || null,
      tasks,
    };
  }

  async processDueReminders(limitTenants = 25): Promise<{
    tenants_scanned: number;
    reminders_sent: number;
    reminders_completed: number;
    reminders_failed: number;
  }> {
    if (!this.db || !this.emailService) {
      return { tenants_scanned: 0, reminders_sent: 0, reminders_completed: 0, reminders_failed: 0 };
    }

    const tenants = await this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `SELECT id, name
         FROM tenants
         WHERE status <> 'Archived'
           AND (to_jsonb(tenants)->>'deleted_at') IS NULL
         ORDER BY created_at ASC
         LIMIT $1`,
        [Math.min(100, Math.max(1, limitTenants))],
      );
      return res.rows;
    });

    let remindersSent = 0;
    let remindersCompleted = 0;
    let remindersFailed = 0;

    for (const tenant of tenants) {
      try {
        const result = await this.processTenantReminders(tenant.id, tenant.name || 'Your Workspace');
        remindersSent += result.sent;
        remindersCompleted += result.completed;
        remindersFailed += result.failed;
      } catch (err: any) {
        this.logger.warn(`Pending work sweep failed for tenant ${tenant.id}: ${err?.message || 'unknown'}`);
      }
    }

    return {
      tenants_scanned: tenants.length,
      reminders_sent: remindersSent,
      reminders_completed: remindersCompleted,
      reminders_failed: remindersFailed,
    };
  }

  async processTenantReminders(
    tenantId: string,
    companyName: string,
  ): Promise<{ sent: number; completed: number; failed: number }> {
    if (!this.db || !this.emailService) {
      return { sent: 0, completed: 0, failed: 0 };
    }

    const tasks = await this.detectTenantPendingTasks(tenantId);
    const now = new Date();
    const baseUrl = this.getAppBaseUrl();

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const compPrefRes = await client.query(
        `SELECT * FROM tenant_notification_preferences WHERE tenant_id = $1::uuid LIMIT 1`,
        [tenantId],
      );
      const companyPrefs = compPrefRes.rows[0] || null;

      // Load Company Admins for company-level & fallback routing
      const adminsRes = await client.query(
        `SELECT u.id, u.email, u.full_name, r.name AS role_name
         FROM tenant_memberships tm
         JOIN users u ON u.id = tm.user_id
         JOIN roles r ON r.id = tm.role_id
         WHERE tm.tenant_id = $1::uuid
           AND tm.status = 'Active'
           AND u.is_active = true
           AND r.name IN ('Company Admin', 'Super Admin')`,
        [tenantId],
      );
      const admins = adminsRes.rows;

      // Load user-level preference overrides
      const userPrefsRes = await client.query(
        `SELECT * FROM user_notification_preferences WHERE tenant_id = $1::uuid`,
        [tenantId],
      );
      const userPrefsMap = new Map<string, any>();
      for (const row of userPrefsRes.rows) {
        userPrefsMap.set(row.user_id, row);
      }

      // Batch-fetch all distinct owner users referenced by tasks to avoid N+1 queries inside the loop
      const ownerIdsToFetch = Array.from(
        new Set(
          tasks
            .filter((t) => t.owner_user_id && (t.category === 'agreement' || t.category === 'signature'))
            .map((t) => t.owner_user_id as string),
        ),
      );
      const ownerUserMap = new Map<string, { id: string; email: string; full_name: string | null }>();
      if (ownerIdsToFetch.length > 0) {
        const ownersRes = await client.query(
          `SELECT id, email, full_name FROM users WHERE id = ANY($1::uuid[]) AND is_active = true`,
          [ownerIdsToFetch],
        );
        for (const row of ownersRes.rows) {
          ownerUserMap.set(row.id, row);
        }
      }

      // Build expected active (task_type, task_id, recipient_scope) tuples
      const activeKeys = new Set<string>();
      let sent = 0;
      let failed = 0;

      for (const task of tasks) {
        let targets: Array<{ scope: string; userId: string | null; email: string; name: string }> = [];

        if (task.owner_user_id && (task.category === 'agreement' || task.category === 'signature')) {
          const owner = ownerUserMap.get(task.owner_user_id);
          if (owner) {
            targets = [{ scope: `user:${owner.id}`, userId: owner.id, email: owner.email, name: owner.full_name || 'Team Member' }];
          }
        }

        if (targets.length === 0) {
          targets = admins.map((a) => ({
            scope: `user:${a.id}`,
            userId: a.id,
            email: a.email,
            name: a.full_name || 'Administrator',
          }));
        }

        for (const target of targets) {
          const effective = resolveEffectivePreferences(
            companyPrefs,
            target.userId ? userPrefsMap.get(target.userId) : null,
            { isMandatoryBillingOrSecurity: Boolean(task.is_mandatory_notice) },
          );

          const categoryEnabled =
            task.category === 'agreement'
              ? effective.agreement_reminders_enabled
              : task.category === 'signature'
                ? effective.signature_reminders_enabled
                : task.category === 'invitation'
                  ? effective.invitation_reminders_enabled
                  : task.category === 'document'
                    ? effective.document_reminders_enabled
                    : effective.subscription_reminders_enabled;

          if (!categoryEnabled) continue;

          const key = `${task.task_type}::${task.task_id}::${target.scope}`;
          activeKeys.add(key);

          await client.query(
            `INSERT INTO pending_work_reminders (
               tenant_id, task_category, task_type, task_id, recipient_scope, recipient_email,
               stage_index, reminder_count, status, first_detected_at, next_reminder_at
             ) VALUES ($1::uuid, $2, $3, $4, $5, $6, 0, 0, 'active', $7, NOW())
             ON CONFLICT (tenant_id, task_type, task_id, recipient_scope) DO NOTHING`,
            [tenantId, task.category, task.task_type, task.task_id, target.scope, target.email, task.pending_since],
          );

          const remRes = await client.query(
            `SELECT * FROM pending_work_reminders
             WHERE tenant_id = $1::uuid AND task_type = $2 AND task_id = $3 AND recipient_scope = $4
               AND status = 'active' AND next_reminder_at <= NOW()
             LIMIT 1`,
            [tenantId, task.task_type, task.task_id, target.scope],
          );
          if (remRes.rows.length === 0) continue;
          const rem = remRes.rows[0];

          const subjectLine = this.getSubjectForTask(task);
          const delivery = await this.emailService!.sendNotification({
            template: 'pending_work_reminder',
            to: target.email,
            tenantId,
            idempotencyKey: `pwr:${rem.id}:stage:${rem.stage_index}`,
            payload: {
              subjectLine,
              companyName,
              recipientName: target.name,
              taskDescription: task.description,
              taskReference: task.reference,
              pendingDuration: formatPendingDuration(task.pending_since, now),
              nextAction: task.next_action,
              actionUrl: `${baseUrl}/`,
            },
            safeMetadata: { task_type: task.task_type, task_id: task.task_id, stage_index: rem.stage_index },
          });

          const nextAt = computeNextReminderAt(
            Number(rem.stage_index || 0),
            effective.reminder_intervals_hours,
            now,
          );

          await client.query(
            `UPDATE pending_work_reminders
             SET stage_index = stage_index + 1,
                 reminder_count = reminder_count + CASE WHEN $2 THEN 1 ELSE 0 END,
                 last_reminded_at = CASE WHEN $2 THEN NOW() ELSE last_reminded_at END,
                 next_reminder_at = $3::timestamptz,
                 last_outbox_id = $4::uuid,
                 last_error_code = $5,
                 updated_at = NOW()
             WHERE id = $1::uuid`,
            [rem.id, delivery.delivered, nextAt.toISOString(), delivery.outboxId, delivery.errorCode || null],
          );

          if (delivery.delivered) sent += 1;
          else failed += 1;
        }
      }

      // Stop reminders immediately for completed or cancelled tasks
      const existingActive = await client.query(
        `SELECT id, task_type, task_id, recipient_scope
         FROM pending_work_reminders
         WHERE tenant_id = $1::uuid AND status = 'active' AND task_category <> 'external_signer'`,
        [tenantId],
      );
      let completed = 0;
      for (const row of existingActive.rows) {
        const key = `${row.task_type}::${row.task_id}::${row.recipient_scope}`;
        if (!activeKeys.has(key)) {
          await client.query(
            `UPDATE pending_work_reminders
             SET status = 'completed', completed_at = NOW(), updated_at = NOW()
             WHERE id = $1::uuid`,
            [row.id],
          );
          completed += 1;
        }
      }

      // Separate External Signer Reminders (never expose internal company dashboard data)
      const extEnabled =
        typeof companyPrefs?.external_signer_reminders_enabled === 'boolean'
          ? companyPrefs.external_signer_reminders_enabled
          : true;

      const extActiveKeys = new Set<string>();
      if (extEnabled) {
        const extRes = await client.query(
          `SELECT sr.id AS recipient_id, sr.name, sr.email, sr.token_expires_at,
                  a.agreement_number, a.template_type, sr.created_at
           FROM signing_recipients sr
           JOIN signing_requests sreq ON sreq.id = sr.signing_request_id
           JOIN agreements a ON a.id = sr.agreement_id
           WHERE sr.tenant_id = $1::uuid
             AND sr.status = 'pending'
             AND sr.revoked_at IS NULL
             AND sr.token_expires_at > NOW()
             AND sreq.status IN ('ACTIVE', 'PENDING')
             AND sreq.revoked_at IS NULL
             AND a.status IN ('Awaiting OTP', 'Awaiting signature', 'Partially signed')`,
          [tenantId],
        );

        const intervals = normalizeReminderIntervals(companyPrefs?.reminder_intervals_hours);
        for (const rec of extRes.rows) {
          const scope = `signer:${rec.recipient_id}`;
          extActiveKeys.add(`external_signer_pending::${rec.recipient_id}::${scope}`);

          // Initial 0h invitation already sent on dispatch; first automatic external reminder starts after 24h
          const firstFollowUpAt = new Date(
            new Date(rec.created_at || now).getTime() + (intervals[1] || 24) * 3_600_000,
          );

          await client.query(
            `INSERT INTO pending_work_reminders (
               tenant_id, task_category, task_type, task_id, recipient_scope, recipient_email,
               stage_index, reminder_count, status, first_detected_at, next_reminder_at
             ) VALUES ($1::uuid, 'external_signer', 'external_signer_pending', $2, $3, $4, 1, 0, 'active', $5, $6)
             ON CONFLICT (tenant_id, task_type, task_id, recipient_scope) DO NOTHING`,
            [tenantId, rec.recipient_id, scope, rec.email, rec.created_at || now, firstFollowUpAt.toISOString()],
          );

          const dueExt = await client.query(
            `SELECT * FROM pending_work_reminders
             WHERE tenant_id = $1::uuid AND task_type = 'external_signer_pending'
               AND task_id = $2 AND recipient_scope = $3
               AND status = 'active' AND next_reminder_at <= NOW()
             LIMIT 1`,
            [tenantId, rec.recipient_id, scope],
          );
          if (dueExt.rows.length === 0) continue;
          const rem = dueExt.rows[0];

          const delivery = await this.emailService!.sendNotification({
            template: 'agreement_sent',
            to: rec.email,
            tenantId,
            idempotencyKey: `ext_rem:${rem.id}:stage:${rem.stage_index}`,
            payload: {
              recipientName: rec.name || 'Signatory',
              agreementTitle: `${rec.template_type} Agreement`,
              agreementNumber: rec.agreement_number,
              signingUrl: `${baseUrl}/`,
              expiresAtText: rec.token_expires_at ? new Date(rec.token_expires_at).toUTCString() : undefined,
              isReminder: true,
            },
            safeMetadata: { agreement_number: rec.agreement_number, reminder: true },
          });

          const nextAt = computeNextReminderAt(Number(rem.stage_index || 1), intervals, now);
          await client.query(
            `UPDATE pending_work_reminders
             SET stage_index = stage_index + 1,
                 reminder_count = reminder_count + CASE WHEN $2 THEN 1 ELSE 0 END,
                 last_reminded_at = CASE WHEN $2 THEN NOW() ELSE last_reminded_at END,
                 next_reminder_at = $3::timestamptz,
                 last_outbox_id = $4::uuid,
                 last_error_code = $5,
                 updated_at = NOW()
             WHERE id = $1::uuid`,
            [rem.id, delivery.delivered, nextAt.toISOString(), delivery.outboxId, delivery.errorCode || null],
          );
          if (delivery.delivered) sent += 1;
          else failed += 1;
        }
      }

      // Stop external signer reminders immediately when signed/declined/expired
      const existingExtActive = await client.query(
        `SELECT id, task_type, task_id, recipient_scope
         FROM pending_work_reminders
         WHERE tenant_id = $1::uuid AND status = 'active' AND task_category = 'external_signer'`,
        [tenantId],
      );
      for (const row of existingExtActive.rows) {
        const key = `${row.task_type}::${row.task_id}::${row.recipient_scope}`;
        if (!extActiveKeys.has(key)) {
          await client.query(
            `UPDATE pending_work_reminders
             SET status = 'completed', completed_at = NOW(), updated_at = NOW()
             WHERE id = $1::uuid`,
            [row.id],
          );
          completed += 1;
        }
      }

      return { sent, completed, failed };
    });
  }

  private getSubjectForTask(task: DetectedPendingTask): string {
    switch (task.task_type) {
      case 'draft_unsent':
      case 'agreement_company_action':
      case 'overdue_agreement':
        return 'Action Required: Pending Agreement in GSIGN';
      case 'awaiting_signature':
        return 'Reminder: Agreement Awaiting Signature';
      case 'pending_invitation':
        return 'Reminder: Employee Invitation Pending';
      case 'failed_document_processing':
        return 'Action Required: Document Processing Failed';
      case 'upcoming_renewal':
        return 'Upcoming Subscription Renewal';
      case 'expired_subscription':
      case 'failed_renewal':
        return 'Action Required: Subscription Renewal';
      default:
        return 'Action Required: Pending Task in GSIGN';
    }
  }
}
