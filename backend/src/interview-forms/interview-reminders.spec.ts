import { InterviewAppointmentsService } from './interview-appointments.service';

describe('InterviewAppointmentsService Automated Reminder Scheduler', () => {
  const makeHarness = (initialRows: any[], emailHandler?: (input: any) => Promise<any>) => {
    const rows = new Map<string, any>(initialRows.map((r) => [r.id, { ...r }]));
    const events: any[] = [];
    const tenantContextsUsed: string[] = [];
    const sentCalls: any[] = [];

    const mockDb: any = {
      executeAsSuperAdmin: async (fn: any) =>
        fn({
          query: async (sql: string) => {
            if (sql.includes('FROM interview_appointments')) {
              const eligible = Array.from(rows.values())
                .filter((r) => ['Scheduled', 'Rescheduled'].includes(r.status))
                .map((r) => ({ id: r.id, tenant_id: r.tenant_id }));
              return { rows: eligible };
            }
            return { rows: [] };
          },
        }),
      executeWithTenantContext: async (tenantId: string, fn: any) => {
        tenantContextsUsed.push(tenantId);
        return fn({
          query: async (sql: string, params: any[] = []) => {
            if (sql.includes('FROM interview_appointments a')) {
              const row = rows.get(params[1]);
              if (!row || row.tenant_id !== tenantId) return { rows: [] };
              return { rows: [{ ...row }] };
            }
            if (sql.includes('UPDATE interview_appointments')) {
              const row = rows.get(params[1]);
              if (row && row.tenant_id === tenantId) {
                row.reminders_sent_json = JSON.parse(params[2]);
              }
              return { rows: row ? [row] : [] };
            }
            if (sql.includes('INSERT INTO interview_appointment_events')) {
              events.push({
                tenant_id: params[0],
                appointment_id: params[1],
                event_type: params[2],
                details: JSON.parse(params[3]),
              });
              return { rows: [] };
            }
            return { rows: [] };
          },
        });
      },
    };

    const mockEmail: any = {
      sendNotification: jest.fn(async (input: any) => {
        sentCalls.push(input);
        if (emailHandler) return emailHandler(input);
        return { delivered: true, messageId: `msg-${sentCalls.length}` };
      }),
    };

    const service = new InterviewAppointmentsService(mockDb, mockEmail);
    return { service, rows, events, tenantContextsUsed, sentCalls, mockEmail };
  };

  const baseAppt = {
    id: 'appt-1',
    tenant_id: 'tenant-a',
    form_id: 'form-1',
    company_name: 'Genemax',
    candidate_name: 'Priya Nair',
    candidate_email: 'priya@example.com',
    title: 'Backend Engineer Interview',
    scheduled_start: '2026-12-10T10:00:00.000Z',
    duration_minutes: 45,
    timezone: 'Asia/Kolkata',
    interview_mode: 'Video',
    location_or_link: 'https://meet.gsign.in/123',
    interviewers_json: [{ name: 'Hiring Lead', email: 'lead@genemax.in' }],
    participants_json: [],
    reminder_minutes_before: [1440, 60],
    reminders_sent_json: {},
    status: 'Scheduled',
    notes: '',
  };

  it('respects reminder timing windows and multiple reminder intervals', async () => {
    const { service, sentCalls, rows } = makeHarness([baseAppt]);

    // T-30h: neither 24h nor 1h reminder is due
    const rEarly = await service.processDueReminders(new Date('2026-12-09T04:00:00.000Z'));
    expect(rEarly.reminders_sent).toBe(0);
    expect(sentCalls.length).toBe(0);

    // T-20h: only 24h (1440m) reminder is due -> sends to candidate + interviewer (2 emails)
    const r24h = await service.processDueReminders(new Date('2026-12-09T14:00:00.000Z'));
    expect(r24h.reminders_sent).toBe(2);
    expect(sentCalls.length).toBe(2);

    // Repeat at T-19h: duplicate prevention skips already-sent 24h slot, 1h not due yet
    const rDup = await service.processDueReminders(new Date('2026-12-09T15:00:00.000Z'));
    expect(rDup.reminders_sent).toBe(0);
    expect(sentCalls.length).toBe(2);

    // T-45m: 1h (60m) reminder becomes due -> sends 2 more emails
    const r1h = await service.processDueReminders(new Date('2026-12-10T09:15:00.000Z'));
    expect(r1h.reminders_sent).toBe(2);
    expect(sentCalls.length).toBe(4);
    expect(Object.keys(rows.get('appt-1').reminders_sent_json.slots)).toHaveLength(2);
  });

  it('formats scheduled time using the appointment timezone', async () => {
    const nyAppt = {
      ...baseAppt,
      id: 'appt-ny',
      timezone: 'America/New_York',
      reminder_minutes_before: [60],
    };
    const { service, sentCalls } = makeHarness([nyAppt]);

    await service.processDueReminders(new Date('2026-12-10T09:30:00.000Z'));
    expect(sentCalls.length).toBe(2);
    expect(sentCalls[0].payload.timezone).toBe('America/New_York');
    // 10:00 UTC is 05:00 AM EST in America/New_York
    expect(sentCalls[0].payload.scheduledTimeText).toMatch(/5:00/i);
  });

  it('sends fresh reminders after an interview is rescheduled', async () => {
    const { service, sentCalls, rows } = makeHarness([
      { ...baseAppt, reminder_minutes_before: [60] },
    ]);

    // Send reminder for original time
    await service.processDueReminders(new Date('2026-12-10T09:15:00.000Z'));
    expect(sentCalls.length).toBe(2);

    // Simulate reschedule to Dec 12 10:00 UTC
    const row = rows.get('appt-1');
    row.status = 'Rescheduled';
    row.scheduled_start = '2026-12-12T10:00:00.000Z';

    await service.processDueReminders(new Date('2026-12-12T09:15:00.000Z'));
    expect(sentCalls.length).toBe(4);
    expect(Object.keys(row.reminders_sent_json.slots)).toContain('2026-12-12T10:00:00.000Z@60m');
  });

  it('never sends reminders for Cancelled or Completed interviews', async () => {
    const cancelled = { ...baseAppt, id: 'appt-can', status: 'Cancelled', reminder_minutes_before: [60] };
    const completed = { ...baseAppt, id: 'appt-cmp', status: 'Completed', reminder_minutes_before: [60] };
    const { service, sentCalls } = makeHarness([cancelled, completed]);

    const res = await service.processDueReminders(new Date('2026-12-10T09:15:00.000Z'));
    expect(res.appointments_scanned).toBe(0);
    expect(res.reminders_due).toBe(0);
    expect(res.reminders_sent).toBe(0);
    expect(sentCalls.length).toBe(0);
  });

  it('retries only failed recipients on email delivery failure without duplicating successful ones', async () => {
    let failInterviewer = true;
    const { service, sentCalls, events, rows } = makeHarness(
      [{ ...baseAppt, reminder_minutes_before: [60] }],
      async (input) => {
        if (failInterviewer && input.to === 'lead@genemax.in') {
          return { delivered: false, deliveryStatus: 'failed', errorCode: 'PROVIDER_502' };
        }
        return { delivered: true, messageId: 'ok-1' };
      },
    );

    // First attempt: candidate succeeds, interviewer fails -> partial
    const r1 = await service.processDueReminders(new Date('2026-12-10T09:15:00.000Z'));
    expect(r1.reminders_sent).toBe(1);
    expect(r1.reminders_failed).toBe(1);
    expect(sentCalls.map((c) => c.to)).toEqual(['priya@example.com', 'lead@genemax.in']);
    expect(events.some((e) => e.event_type === 'reminder_partial')).toBe(true);

    // Second attempt: provider recovers -> ONLY interviewer is retried, candidate is NOT duplicated
    failInterviewer = false;
    const r2 = await service.processDueReminders(new Date('2026-12-10T09:20:00.000Z'));
    expect(r2.reminders_sent).toBe(1);
    expect(r2.reminders_failed).toBe(0);
    expect(sentCalls.map((c) => c.to)).toEqual([
      'priya@example.com',
      'lead@genemax.in',
      'lead@genemax.in',
    ]);
    const slot = rows.get('appt-1').reminders_sent_json.slots['2026-12-10T10:00:00.000Z@60m'];
    expect(slot.status).toBe('sent');
  });

  it('isolates reminders strictly per tenant context', async () => {
    const apptA = { ...baseAppt, id: 'appt-a', tenant_id: 'tenant-a', reminder_minutes_before: [60] };
    const apptB = {
      ...baseAppt,
      id: 'appt-b',
      tenant_id: 'tenant-b',
      candidate_email: 'bob@tenantb.com',
      interviewers_json: [{ name: 'B HR', email: 'hr@tenantb.com' }],
      reminder_minutes_before: [60],
    };
    const { service, tenantContextsUsed, sentCalls } = makeHarness([apptA, apptB]);

    await service.processDueReminders(new Date('2026-12-10T09:15:00.000Z'));
    expect(tenantContextsUsed).toEqual(['tenant-a', 'tenant-b']);
    expect(sentCalls.filter((c) => c.tenantId === 'tenant-a').map((c) => c.to)).toEqual([
      'priya@example.com',
      'lead@genemax.in',
    ]);
    expect(sentCalls.filter((c) => c.tenantId === 'tenant-b').map((c) => c.to)).toEqual([
      'bob@tenantb.com',
      'hr@tenantb.com',
    ]);
  });
});
