import { BadRequestException } from '@nestjs/common';
import { PendingWorkController } from './pending-work.controller';
import { PendingWorkService } from './pending-work.service';
import {
  computeNextReminderAt,
  formatPendingDuration,
  resolveEffectivePreferences,
} from './pending-work.types';

describe('Pending Work Reminder & Notification System (Part B)', () => {
  const tenantA = '11111111-1111-1111-1111-111111111111';

  it('computes 0h -> 24h -> 72h -> 7d (168h) recurring reminder intervals accurately', () => {
    const base = new Date('2026-12-01T00:00:00.000Z');
    const afterInitial = computeNextReminderAt(0, [0, 24, 72, 168], base);
    expect(afterInitial.toISOString()).toBe('2026-12-02T00:00:00.000Z'); // +24h

    const after24h = computeNextReminderAt(1, [0, 24, 72, 168], base);
    expect(after24h.toISOString()).toBe('2026-12-04T00:00:00.000Z'); // +72h

    const after72h = computeNextReminderAt(2, [0, 24, 72, 168], base);
    expect(after72h.toISOString()).toBe('2026-12-08T00:00:00.000Z'); // +168h (7d)

    const recurring7d = computeNextReminderAt(5, [0, 24, 72, 168], base);
    expect(recurring7d.toISOString()).toBe('2026-12-08T00:00:00.000Z'); // +168h (7d)
  });

  it('enforces user -> company preference precedence and mandatory billing/security notice policy', () => {
    const resolved = resolveEffectivePreferences(
      {
        agreement_reminders_enabled: true,
        signature_reminders_enabled: true,
        subscription_reminders_enabled: false,
        timezone: 'Asia/Kolkata',
      },
      {
        agreement_reminders_enabled: false,
        timezone: 'America/New_York',
      },
    );
    expect(resolved.agreement_reminders_enabled).toBe(false); // user override wins
    expect(resolved.signature_reminders_enabled).toBe(true); // inherited from company
    expect(resolved.timezone).toBe('America/New_York');

    const mandatory = resolveEffectivePreferences(
      { subscription_reminders_enabled: false },
      { subscription_reminders_enabled: false },
      { isMandatoryBillingOrSecurity: true },
    );
    expect(mandatory.subscription_reminders_enabled).toBe(true);
  });

  it('formats pending duration cleanly across hours and days', () => {
    const now = new Date('2026-12-02T12:00:00.000Z');
    expect(formatPendingDuration('2026-12-02T11:45:00.000Z', now)).toBe('Less than 1 hour');
    expect(formatPendingDuration('2026-12-02T07:00:00.000Z', now)).toBe('5 hours');
    expect(formatPendingDuration('2026-11-29T12:00:00.000Z', now)).toBe('3 days');
  });

  it('enforces tenant context on PendingWorkController', async () => {
    const controller = new PendingWorkController(new PendingWorkService());
    await expect(controller.getSummary(null)).rejects.toThrow(BadRequestException);
  });

  it('detects pending tasks, routes to owner/admins, dispatches idempotent email, and stops completed tasks', async () => {
    const sentNotifications: any[] = [];
    const emailService = {
      sendNotification: jest.fn(async (input: any) => {
        sentNotifications.push(input);
        return { outboxId: '11111111-2222-3333-4444-555555555555', delivered: true, deliveryStatus: 'sent' };
      }),
    } as any;

    const query = jest.fn(async (sql: string) => {
      if (sql.includes('FROM agreements') && sql.includes('status IN')) {
        return {
          rows: [
            {
              id: 'ag-1',
              agreement_number: 'AGR-2026-0099',
              template_type: 'NDA',
              department: 'Legal',
              status: 'Draft',
              created_by: 'owner-1',
              created_at: new Date('2026-12-01T00:00:00.000Z'),
              updated_at: new Date('2026-12-01T00:00:00.000Z'),
              expires_at: null,
            },
          ],
        };
      }
      if (sql.includes('FROM invitations')) return { rows: [] };
      if (sql.includes('FROM signing_finalizations')) return { rows: [] };
      if (sql.includes('FROM tenant_subscriptions')) return { rows: [] };
      if (sql.includes('FROM tenant_notification_preferences')) return { rows: [] };
      if (sql.includes('FROM tenant_memberships')) {
        return { rows: [{ id: 'admin-1', email: 'admin@test.in', full_name: 'Admin User', role_name: 'Company Admin' }] };
      }
      if (sql.includes('FROM user_notification_preferences')) return { rows: [] };
      if (sql.includes('FROM users WHERE id =')) {
        return { rows: [{ id: 'owner-1', email: 'owner@test.in', full_name: 'Agreement Owner' }] };
      }
      if (sql.includes('SELECT * FROM pending_work_reminders')) {
        return {
          rows: [
            {
              id: 'rem-1',
              tenant_id: tenantA,
              task_type: 'draft_unsent',
              task_id: 'ag-1',
              recipient_scope: 'user:owner-1',
              stage_index: 0,
              reminder_count: 0,
            },
          ],
        };
      }
      if (sql.includes("WHERE tenant_id = $1::uuid AND status = 'active' AND task_category <> 'external_signer'")) {
        return {
          rows: [
            { id: 'rem-old-completed', task_type: 'draft_unsent', task_id: 'ag-done', recipient_scope: 'user:owner-1' },
          ],
        };
      }
      if (sql.includes('FROM signing_recipients sr')) {
        return {
          rows: [
            {
              recipient_id: 'rec-ext-1',
              name: 'External Signer',
              email: 'signer@partner.in',
              token_expires_at: new Date('2026-12-10T00:00:00.000Z'),
              agreement_number: 'AGR-2026-0099',
              template_type: 'NDA',
              created_at: new Date('2026-11-29T00:00:00.000Z'),
            },
          ],
        };
      }
      if (sql.includes("task_type = 'external_signer_pending'")) {
        return {
          rows: [
            {
              id: 'rem-ext-1',
              stage_index: 1,
            },
          ],
        };
      }
      if (sql.includes("task_category = 'external_signer'")) {
        return { rows: [] };
      }
      return { rows: [] };
    });

    const db = {
      executeWithTenantContext: jest.fn(async (_tid: string, fn: (c: any) => Promise<any>) => fn({ query })),
    } as any;

    const svc = new PendingWorkService(db, emailService);
    const res = await svc.processTenantReminders(tenantA, 'Acme Corp');

    expect(res.sent).toBe(2); // 1 internal owner reminder + 1 external signer reminder
    expect(res.completed).toBe(1); // 1 obsolete completed task suppressed
    expect(sentNotifications[0].template).toBe('pending_work_reminder');
    expect(sentNotifications[0].to).toBe('owner@test.in');
    expect(sentNotifications[0].idempotencyKey).toBe('pwr:rem-1:stage:0');
    expect(sentNotifications[1].template).toBe('agreement_sent');
    expect(sentNotifications[1].to).toBe('signer@partner.in');
    expect(sentNotifications[1].payload.isReminder).toBe(true);
  });
});
