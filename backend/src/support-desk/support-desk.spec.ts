import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Client } from 'pg';
import { AppModule } from '../app.module';
import { DatabaseService } from '../database/database.service';
import { verifySafeIntegrationTarget } from '../database/test-db-guard';
import { EmailService } from '../notifications/email.service';
import { SupportDeskService } from './support-desk.service';

describe('GSIGN Support Desk Integration & Security Tests', () => {
  let moduleRef: TestingModule;
  let supportService: SupportDeskService;
  let db: DatabaseService;
  let adminClient: Client;

  let tenantAId: string;
  let tenantBId: string;
  let adminAId: string;
  let memberAId: string;
  let adminBId: string;

  beforeAll(async () => {
    const { adminDbUrl } = await verifySafeIntegrationTarget();
    adminClient = new Client({ connectionString: adminDbUrl });
    await adminClient.connect();

    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    supportService = moduleRef.get<SupportDeskService>(SupportDeskService);
    db = moduleRef.get<DatabaseService>(DatabaseService);

    const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const tA = await adminClient.query(
      `INSERT INTO tenants (name, slug, contact_email, contact_phone, status)
       VALUES ($1, $2, $3, '+91 90000 11111', 'Active') RETURNING id`,
      [`Support Tenant A ${runId}`, `support-a-${runId}`, `t-a-${runId}@example.com`],
    );
    tenantAId = tA.rows[0].id;

    const tB = await adminClient.query(
      `INSERT INTO tenants (name, slug, contact_email, contact_phone, status)
       VALUES ($1, $2, $3, '+91 90000 22222', 'Active') RETURNING id`,
      [`Support Tenant B ${runId}`, `support-b-${runId}`, `t-b-${runId}@example.com`],
    );
    tenantBId = tB.rows[0].id;

    const uAdminA = await adminClient.query(
      `INSERT INTO users (email, password_hash, full_name, is_super_admin)
       VALUES ($1, 'hash', 'Admin Alpha', false) RETURNING id`,
      [`admin-a-${runId}@example.com`],
    );
    adminAId = uAdminA.rows[0].id;

    const uMemberA = await adminClient.query(
      `INSERT INTO users (email, password_hash, full_name, is_super_admin)
       VALUES ($1, 'hash', 'Member Alpha', false) RETURNING id`,
      [`member-a-${runId}@example.com`],
    );
    memberAId = uMemberA.rows[0].id;

    const uAdminB = await adminClient.query(
      `INSERT INTO users (email, password_hash, full_name, is_super_admin)
       VALUES ($1, 'hash', 'Admin Beta', false) RETURNING id`,
      [`admin-b-${runId}@example.com`],
    );
    adminBId = uAdminB.rows[0].id;

    const adminRole = await adminClient.query(`SELECT id FROM roles WHERE name = 'Company Admin' LIMIT 1`);
    const viewerRole = await adminClient.query(`SELECT id FROM roles WHERE name != 'Company Admin' AND name != 'HR Manager' LIMIT 1`);
    const adminRoleId = adminRole.rows[0].id;
    const memberRoleId = viewerRole.rows[0]?.id || adminRoleId;

    await adminClient.query(
      `INSERT INTO tenant_memberships (tenant_id, user_id, role_id, status) VALUES
       ($1::uuid, $2::uuid, $3::uuid, 'Active'),
       ($1::uuid, $4::uuid, $5::uuid, 'Active'),
       ($6::uuid, $7::uuid, $3::uuid, 'Active')`,
      [tenantAId, adminAId, adminRoleId, memberAId, memberRoleId, tenantBId, adminBId],
    );
  });

  afterAll(async () => {
    if (adminClient) {
      if (tenantAId) await adminClient.query(`DELETE FROM tenants WHERE id = $1::uuid`, [tenantAId]);
      if (tenantBId) await adminClient.query(`DELETE FROM tenants WHERE id = $1::uuid`, [tenantBId]);
      for (const uid of [adminAId, memberAId, adminBId]) {
        if (uid) await adminClient.query(`DELETE FROM users WHERE id = $1::uuid`, [uid]);
      }
      await adminClient.end();
    }
    if (moduleRef) {
      await moduleRef.close();
    }
  });

  it('creates tickets with validated attachments, enforces tenant isolation, hides internal notes from requesters, and records audit logs', async () => {
    const memberActor = {
      userId: memberAId,
      email: 'member@alpha.test',
      fullName: 'Member Alpha',
      role: 'Employee',
      isSuperAdmin: false,
      isPlatformOwner: false,
      permissions: [],
    };
    const staffActorA = {
      userId: adminAId,
      email: 'admin@alpha.test',
      fullName: 'Admin Alpha',
      role: 'Company Admin',
      isSuperAdmin: false,
      isPlatformOwner: false,
      permissions: ['tenant:manage'],
    };
    const staffActorB = {
      userId: adminBId,
      email: 'admin@beta.test',
      fullName: 'Admin Beta',
      role: 'Company Admin',
      isSuperAdmin: false,
      isPlatformOwner: false,
      permissions: ['tenant:manage'],
    };

    // Reject disallowed executable attachment
    await expect(
      supportService.createTicket(
        memberActor,
        tenantAId,
        { subject: 'Bad attachment', description: 'Testing upload validation', priority: 'medium' },
        [{ originalname: 'malware.exe', mimetype: 'application/octet-stream', size: 100, buffer: Buffer.from('MZ') }],
      ),
    ).rejects.toThrow(BadRequestException);

    // Create valid ticket with PDF attachment
    const created = await supportService.createTicket(
      memberActor,
      tenantAId,
      { subject: 'Cannot download signed agreement', description: 'Download button returns 403.', category: 'Agreements & Signing', priority: 'high' },
      [{ originalname: 'screenshot.png', mimetype: 'image/png', size: 12, buffer: Buffer.from('PNGDATA12345') }],
    );
    expect(created.ticket_number).toMatch(/^TKT-\d{8}-[A-F0-9]{6}$/);
    expect(created.attachments).toHaveLength(1);

    // Non-staff requester cannot list all tickets, view reports, or post internal notes
    await expect(supportService.listAllTickets(memberActor, tenantAId)).rejects.toThrow(ForbiddenException);
    await expect(supportService.getReports(memberActor, tenantAId)).rejects.toThrow(ForbiddenException);
    await expect(
      supportService.addMessage(memberActor, tenantAId, created.id, {
        body: 'Trying internal note',
        is_internal_note: true,
      }),
    ).rejects.toThrow(ForbiddenException);

    // Staff adds a private internal note + internal attachment
    const noteRes = await supportService.addMessage(
      staffActorA,
      tenantAId,
      created.id,
      { body: 'Internal: check S3 bucket ACL for tenant A', is_internal_note: true },
      [{ originalname: 'debug.txt', mimetype: 'text/plain', size: 10, buffer: Buffer.from('debug-info') }],
    );
    const internalAttachmentId = noteRes.attachments[0].id;

    // Requester sees public message + public attachment, NEVER internal note or internal attachment
    const memberDetail = await supportService.getTicketDetail(memberActor, tenantAId, created.id);
    expect(memberDetail.messages.some((m: any) => m.is_internal_note)).toBe(false);
    expect(memberDetail.attachments.some((a: any) => a.is_internal)).toBe(false);
    await expect(
      supportService.downloadAttachment(memberActor, tenantAId, created.id, internalAttachmentId),
    ).rejects.toThrow(ForbiddenException);

    // Staff sees internal note + can download internal attachment
    const staffDetail = await supportService.getTicketDetail(staffActorA, tenantAId, created.id);
    expect(staffDetail.messages.some((m: any) => m.is_internal_note)).toBe(true);
    const dl = await supportService.downloadAttachment(staffActorA, tenantAId, created.id, internalAttachmentId);
    expect(dl.buffer.toString()).toBe('debug-info');

    // Cross-tenant isolation: Tenant B staff cannot see Tenant A ticket
    await expect(supportService.getTicketDetail(staffActorB, tenantBId, created.id)).rejects.toThrow();

    // Assign & resolve ticket
    const resolved = await supportService.updateTicket(staffActorA, tenantAId, created.id, {
      assigned_to_user_id: adminAId,
      status: 'resolved',
      priority: 'urgent',
    });
    expect(resolved.status).toBe('resolved');
    expect(resolved.assigned_to_user_id).toBe(adminAId);

    // Verify audit logs recorded
    const auditRes = await db.executeWithTenantContext(tenantAId, (client) =>
      client.query(`SELECT action FROM audit_logs WHERE target_id = $1::text`, [created.id]),
    );
    const actions = auditRes.rows.map((r: any) => r.action);
    expect(actions).toContain('SUPPORT_TICKET_CREATED');
    expect(actions).toContain('SUPPORT_INTERNAL_NOTE_ADDED');
    expect(actions).toContain('SUPPORT_TICKET_RESOLVED');
  });

  it('supports Knowledge Base search, Feature Requests workflow, and Support Reports', async () => {
    const memberActor = {
      userId: memberAId,
      email: 'member@alpha.test',
      fullName: 'Member Alpha',
      role: 'Employee',
      permissions: [],
    };
    const staffActorA = {
      userId: adminAId,
      email: 'admin@alpha.test',
      fullName: 'Admin Alpha',
      role: 'Company Admin',
      permissions: ['tenant:manage'],
    };

    const kb = await supportService.listKbArticles(memberActor, tenantAId, { search: 'MFA' });
    expect(kb.length).toBeGreaterThanOrEqual(1);

    const fr = await supportService.createFeatureRequest(memberActor, tenantAId, {
      title: 'Bulk CSV Agreement Import',
      description: 'Allow uploading CSV recipient lists for batch agreements.',
      category: 'Workflow',
    });
    expect(fr.status).toBe('submitted');

    await expect(
      supportService.reviewFeatureRequest(memberActor, tenantAId, fr.id, { status: 'planned' }),
    ).rejects.toThrow(ForbiddenException);

    const reviewed = await supportService.reviewFeatureRequest(staffActorA, tenantAId, fr.id, {
      status: 'planned',
      admin_notes: 'Scheduled for next release',
    });
    expect(reviewed.status).toBe('planned');

    const reports = await supportService.getReports(staffActorA, tenantAId);
    expect(Array.isArray(reports.ticket_volume_by_status)).toBe(true);
    expect(Array.isArray(reports.staff_workload)).toBe(true);
  });

  it('verifies dashboard statistics, My Tickets / All Tickets filtering, chronological replies, and email notification triggers', async () => {
    const emailService = moduleRef.get<EmailService>(EmailService);
    const sendSpy = jest
      .spyOn(emailService, 'sendNotification')
      .mockResolvedValue({ delivered: true, outboxId: 'mock-outbox', status: 'SENT' } as any);

    const memberActor = {
      userId: memberAId,
      email: 'member@alpha.test',
      fullName: 'Member Alpha',
      role: 'Employee',
      isSuperAdmin: false,
      isPlatformOwner: false,
      permissions: [],
    };
    const staffActorA = {
      userId: adminAId,
      email: 'admin@alpha.test',
      fullName: 'Admin Alpha',
      role: 'Company Admin',
      isSuperAdmin: false,
      isPlatformOwner: false,
      permissions: ['tenant:manage'],
    };

    try {
      const ticket = await supportService.createTicket(memberActor, tenantAId, {
        subject: 'GSIGN Support Desk Verification',
        description: 'Initial ticket description for chronological check.',
        category: 'General',
        priority: 'low',
      });

      // Creation notification triggered
      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'member@alpha.test',
          template: 'support_ticket_update',
        }),
      );

      // Dashboard statistics reflect open ticket for both requester and staff
      const memberDash = await supportService.getDashboard(memberActor, tenantAId);
      expect(memberDash.is_support_staff).toBe(false);
      expect(memberDash.total_tickets).toBeGreaterThanOrEqual(1);
      expect(memberDash.open_tickets).toBeGreaterThanOrEqual(1);

      const staffDash = await supportService.getDashboard(staffActorA, tenantAId);
      expect(staffDash.is_support_staff).toBe(true);
      expect(staffDash.total_tickets).toBeGreaterThanOrEqual(1);

      // My Tickets & All Tickets filtering
      const myFiltered = await supportService.listMyTickets(memberActor, tenantAId, {
        search: ticket.ticket_number,
        status: 'open',
      });
      expect(myFiltered.some((t: any) => t.id === ticket.id)).toBe(true);

      const allFiltered = await supportService.listAllTickets(staffActorA, tenantAId, {
        search: 'GSIGN Support Desk Verification',
        priority: 'low',
        status: 'open',
      });
      expect(allFiltered.some((t: any) => t.id === ticket.id)).toBe(true);

      // Staff public reply -> transitions open -> waiting_for_response and triggers email
      await supportService.addMessage(staffActorA, tenantAId, ticket.id, {
        body: 'Staff public reply #1',
        is_internal_note: false,
      });

      // Requester public reply -> transitions waiting_for_response -> open
      await supportService.addMessage(memberActor, tenantAId, ticket.id, {
        body: 'Requester follow-up reply #2',
        is_internal_note: false,
      });

      // Verify chronological conversation order
      const detail = await supportService.getTicketDetail(memberActor, tenantAId, ticket.id);
      expect(detail.messages.map((m: any) => m.body)).toEqual([
        'Initial ticket description for chronological check.',
        'Staff public reply #1',
        'Requester follow-up reply #2',
      ]);

      // Assignment + priority + status triggers notifications
      sendSpy.mockClear();
      const updated = await supportService.updateTicket(staffActorA, tenantAId, ticket.id, {
        assigned_to_user_id: adminAId,
        priority: 'high',
        status: 'in_progress',
      });
      expect(updated.priority).toBe('high');
      expect(updated.status).toBe('in_progress');
      expect(sendSpy).toHaveBeenCalledTimes(2); // assignee email + requester status email
    } finally {
      sendSpy.mockRestore();
    }
  });
});
