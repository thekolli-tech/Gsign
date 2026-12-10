import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import * as path from 'path';
import { PoolClient } from 'pg';
import { DatabaseService } from '../database/database.service';
import { StorageService } from '../documents/storage.service';
import { EmailService } from '../notifications/email.service';
import {
  ALLOWED_SUPPORT_ATTACHMENT_EXTENSIONS,
  FEATURE_REQUEST_STATUSES,
  FeatureRequestStatus,
  MAX_SUPPORT_ATTACHMENT_BYTES,
  SLA_HOURS_BY_PRIORITY,
  SUPPORT_TICKET_PRIORITIES,
  SUPPORT_TICKET_STATUSES,
  SupportActor,
  SupportTicketPriority,
  SupportTicketStatus,
  UploadedSupportFile,
} from './support-desk.types';

@Injectable()
export class SupportDeskService {
  private readonly logger = new Logger(SupportDeskService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly storageService: StorageService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  isSupportStaff(actor: SupportActor): boolean {
    if (actor.isPlatformOwner || actor.isSuperAdmin) return true;
    const role = (actor.role || '').trim().toLowerCase();
    if (['company admin', 'hr manager', 'support agent', 'support manager'].includes(role)) {
      return true;
    }
    const perms = Array.isArray(actor.permissions) ? actor.permissions : [];
    return perms.includes('support:manage') || perms.includes('tenant:manage');
  }

  private assertSupportStaff(actor: SupportActor, action: string): void {
    if (!this.isSupportStaff(actor)) {
      throw new ForbiddenException(`Only authorized support staff can ${action}.`);
    }
  }

  private async runScoped<T>(
    actor: SupportActor,
    tenantId: string | null,
    fn: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    if (actor.isPlatformOwner || actor.isSuperAdmin) {
      return this.db.executeAsSuperAdmin(fn);
    }
    if (!tenantId) {
      throw new BadRequestException('Workspace tenant context is required.');
    }
    return this.db.executeWithTenantContext(tenantId, fn);
  }

  private validateUploadedFile(file: UploadedSupportFile): { ext: string; safeName: string } {
    if (!file || !file.buffer || file.size <= 0) {
      throw new BadRequestException('Uploaded attachment is empty.');
    }
    if (file.size > MAX_SUPPORT_ATTACHMENT_BYTES) {
      throw new BadRequestException('Attachment exceeds maximum allowed size of 10 MB.');
    }
    const rawName = path.basename(file.originalname || 'attachment');
    const ext = path.extname(rawName).toLowerCase();
    if (!ALLOWED_SUPPORT_ATTACHMENT_EXTENSIONS.has(ext)) {
      throw new BadRequestException(
        `Unsupported attachment type (${ext || 'unknown'}). Allowed: PDF, PNG, JPG, WEBP, TXT, CSV, DOCX.`,
      );
    }
    const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180) || `file${ext}`;
    return { ext, safeName };
  }

  private async storeAttachment(
    client: PoolClient,
    params: {
      ticketId: string;
      messageId: string;
      tenantId: string;
      userId: string;
      isInternal: boolean;
      file: UploadedSupportFile;
    },
  ) {
    const { safeName } = this.validateUploadedFile(params.file);
    const key = `support/${params.tenantId}/${params.ticketId}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeName}`;
    const stored = await this.storageService.putPrivateObject(
      key,
      params.file.buffer,
      params.file.mimetype || 'application/octet-stream',
    );
    const compositeStorageKey = `${stored.provider}|${stored.bucket}|${stored.key}`;
    const res = await client.query(
      `INSERT INTO support_ticket_attachments
       (ticket_id, message_id, tenant_id, uploaded_by_user_id, file_name, mime_type, byte_size, storage_key, is_internal)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, $9)
       RETURNING id, ticket_id, message_id, file_name, mime_type, byte_size, is_internal, created_at`,
      [
        params.ticketId,
        params.messageId,
        params.tenantId,
        params.userId,
        safeName,
        params.file.mimetype || 'application/octet-stream',
        params.file.size,
        compositeStorageKey,
        params.isInternal,
      ],
    );
    return res.rows[0];
  }

  private async recordAudit(
    client: PoolClient,
    params: {
      tenantId: string;
      actorId: string;
      actorEmail: string;
      actorRole: string;
      action: string;
      targetId: string;
      reason?: string;
      metadata?: Record<string, any>;
    },
  ): Promise<void> {
    await client.query(
      `INSERT INTO audit_logs (tenant_id, actor_id, actor_email, actor_role, action, target_type, target_id, reason, metadata)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'support_ticket', $6::text, $7, $8::jsonb)`,
      [
        params.tenantId,
        params.actorId,
        params.actorEmail || 'system@gsign.in',
        params.actorRole || 'user',
        params.action,
        params.targetId,
        params.reason || null,
        JSON.stringify(params.metadata || {}),
      ],
    );
  }

  private async dispatchTicketEmail(
    toEmail: string | null | undefined,
    ticketNumber: string,
    subject: string,
    bodyText: string,
  ): Promise<void> {
    if (!toEmail || !this.emailService) return;
    try {
      await this.emailService.sendNotification({
        to: toEmail,
        template: 'support_ticket_update',
        payload: {
          ticketNumber,
          subject,
          message: bodyText,
        },
      });
    } catch (err: any) {
      this.logger.warn(`Support Desk notification email skipped/failed: ${err?.message || 'unknown'}`);
    }
  }

  // =========================================================================
  // 1. DASHBOARD & REPORTING
  // =========================================================================

  async getDashboard(actor: SupportActor, tenantId: string | null) {
    const staff = this.isSupportStaff(actor);
    return this.runScoped(actor, tenantId, async (client) => {
      const scopeClause = staff ? '1=1' : 'requester_user_id = $1::uuid';
      const params = staff ? [] : [actor.userId];

      const countsRes = await client.query(
        `SELECT
           COUNT(*)::int AS total_tickets,
           COUNT(*) FILTER (WHERE status = 'open')::int AS open_tickets,
           COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress_tickets,
           COUNT(*) FILTER (WHERE status = 'waiting_for_response')::int AS waiting_for_response_tickets,
           COUNT(*) FILTER (WHERE status = 'resolved')::int AS resolved_tickets,
           COUNT(*) FILTER (WHERE status = 'closed')::int AS closed_tickets,
           COUNT(*) FILTER (WHERE status NOT IN ('resolved', 'closed') AND due_at < NOW())::int AS overdue_tickets
         FROM support_tickets
         WHERE ${scopeClause}`,
        params,
      );

      const activityRes = await client.query(
        `SELECT id, ticket_number, subject, status, priority, requester_name, assigned_to_name, last_activity_at, due_at
         FROM support_tickets
         WHERE ${scopeClause}
         ORDER BY last_activity_at DESC
         LIMIT 8`,
        params,
      );

      return {
        ...countsRes.rows[0],
        is_support_staff: staff,
        recent_activity: activityRes.rows,
      };
    });
  }

  async getReports(actor: SupportActor, tenantId: string | null) {
    this.assertSupportStaff(actor, 'view support reports');
    return this.runScoped(actor, tenantId, async (client) => {
      const [byStatus, byCategory, byPriority, avgRes, overdueRes, workloadRes] = await Promise.all([
        client.query(
          `SELECT status, COUNT(*)::int AS count FROM support_tickets GROUP BY status ORDER BY count DESC`,
        ),
        client.query(
          `SELECT category, COUNT(*)::int AS count FROM support_tickets GROUP BY category ORDER BY count DESC`,
        ),
        client.query(
          `SELECT priority, COUNT(*)::int AS count FROM support_tickets GROUP BY priority ORDER BY count DESC`,
        ),
        client.query(
          `SELECT COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600.0)::numeric, 2), 0)::float AS avg_resolution_hours
           FROM support_tickets
           WHERE resolved_at IS NOT NULL`,
        ),
        client.query(
          `SELECT id, ticket_number, subject, priority, status, requester_name, assigned_to_name, due_at
           FROM support_tickets
           WHERE status NOT IN ('resolved', 'closed') AND due_at < NOW()
           ORDER BY due_at ASC
           LIMIT 25`,
        ),
        client.query(
          `SELECT
             COALESCE(assigned_to_user_id::text, 'unassigned') AS assignee_id,
             COALESCE(assigned_to_name, 'Unassigned') AS assignee_name,
             COUNT(*) FILTER (WHERE status IN ('open', 'in_progress', 'waiting_for_response'))::int AS active_count,
             COUNT(*) FILTER (WHERE status IN ('resolved', 'closed'))::int AS resolved_count,
             COUNT(*)::int AS total_count
           FROM support_tickets
           GROUP BY assigned_to_user_id, assigned_to_name
           ORDER BY active_count DESC, total_count DESC`,
        ),
      ]);

      return {
        ticket_volume_by_status: byStatus.rows,
        ticket_volume_by_category: byCategory.rows,
        ticket_volume_by_priority: byPriority.rows,
        average_resolution_hours: avgRes.rows[0]?.avg_resolution_hours ?? 0,
        overdue_tickets: overdueRes.rows,
        staff_workload: workloadRes.rows,
      };
    });
  }

  // =========================================================================
  // 2. TICKET CREATION & LISTING
  // =========================================================================

  async createTicket(
    actor: SupportActor,
    tenantId: string | null,
    input: { subject: string; description: string; category?: string; priority?: string },
    files: UploadedSupportFile[] = [],
  ) {
    const effectiveTenantId = tenantId || actor.tenantId;
    if (!effectiveTenantId) {
      throw new BadRequestException('Workspace tenant context is required to create a support ticket.');
    }
    const subject = String(input.subject || '').trim();
    const description = String(input.description || '').trim();
    if (subject.length < 3 || subject.length > 200) {
      throw new BadRequestException('Ticket subject must be between 3 and 200 characters.');
    }
    if (description.length < 5) {
      throw new BadRequestException('Ticket description must be at least 5 characters.');
    }

    const priority = (String(input.priority || 'medium').toLowerCase() as SupportTicketPriority);
    if (!SUPPORT_TICKET_PRIORITIES.includes(priority)) {
      throw new BadRequestException('Invalid ticket priority.');
    }
    const category = String(input.category || 'general').trim().slice(0, 64) || 'general';
    const slaHours = SLA_HOURS_BY_PRIORITY[priority];
    const ticketNumber = `TKT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    const created = await this.runScoped(actor, effectiveTenantId, async (client) => {
      const ticketRes = await client.query(
        `INSERT INTO support_tickets
         (ticket_number, tenant_id, requester_user_id, requester_email, requester_name, subject, description, category, priority, status, due_at)
         VALUES ($1, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, 'open', NOW() + ($10 || ' hours')::interval)
         RETURNING *`,
        [
          ticketNumber,
          effectiveTenantId,
          actor.userId,
          actor.email,
          actor.fullName || actor.email,
          subject,
          description,
          category,
          priority,
          String(slaHours),
        ],
      );
      const ticket = ticketRes.rows[0];

      const msgRes = await client.query(
        `INSERT INTO support_ticket_messages
         (ticket_id, tenant_id, author_user_id, author_name, author_role, body, is_internal_note)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, false)
         RETURNING *`,
        [
          ticket.id,
          effectiveTenantId,
          actor.userId,
          actor.fullName || actor.email,
          actor.role || 'User',
          description,
        ],
      );

      const attachments = [];
      for (const file of files) {
        attachments.push(
          await this.storeAttachment(client, {
            ticketId: ticket.id,
            messageId: msgRes.rows[0].id,
            tenantId: effectiveTenantId,
            userId: actor.userId,
            isInternal: false,
            file,
          }),
        );
      }

      await this.recordAudit(client, {
        tenantId: effectiveTenantId,
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role || 'User',
        action: 'SUPPORT_TICKET_CREATED',
        targetId: ticket.id,
        metadata: { ticket_number: ticketNumber, priority, category },
      });

      return { ...ticket, attachments };
    });

    await this.dispatchTicketEmail(
      actor.email,
      created.ticket_number,
      `Support Ticket Created: ${created.subject}`,
      `Your support ticket ${created.ticket_number} has been logged with priority ${created.priority}.`,
    );

    return created;
  }

  async listMyTickets(
    actor: SupportActor,
    tenantId: string | null,
    filters: { search?: string; status?: string } = {},
  ) {
    return this.runScoped(actor, tenantId, async (client) => {
      const conditions = ['requester_user_id = $1::uuid'];
      const params: any[] = [actor.userId];
      if (filters.status && SUPPORT_TICKET_STATUSES.includes(filters.status as SupportTicketStatus)) {
        params.push(filters.status);
        conditions.push(`status = $${params.length}`);
      }
      if (filters.search?.trim()) {
        params.push(`%${filters.search.trim()}%`);
        conditions.push(
          `(ticket_number ILIKE $${params.length} OR subject ILIKE $${params.length})`,
        );
      }
      const res = await client.query(
        `SELECT * FROM support_tickets WHERE ${conditions.join(' AND ')} ORDER BY last_activity_at DESC LIMIT 200`,
        params,
      );
      return res.rows;
    });
  }

  async listAllTickets(
    actor: SupportActor,
    tenantId: string | null,
    filters: {
      search?: string;
      status?: string;
      priority?: string;
      category?: string;
      assigned_to?: string;
      overdue?: string;
    } = {},
  ) {
    this.assertSupportStaff(actor, 'view all support tickets');
    return this.runScoped(actor, tenantId, async (client) => {
      const conditions: string[] = ['1=1'];
      const params: any[] = [];

      if (filters.status && SUPPORT_TICKET_STATUSES.includes(filters.status as SupportTicketStatus)) {
        params.push(filters.status);
        conditions.push(`status = $${params.length}`);
      }
      if (filters.priority && SUPPORT_TICKET_PRIORITIES.includes(filters.priority as SupportTicketPriority)) {
        params.push(filters.priority);
        conditions.push(`priority = $${params.length}`);
      }
      if (filters.category?.trim()) {
        params.push(filters.category.trim());
        conditions.push(`category = $${params.length}`);
      }
      if (filters.assigned_to === 'unassigned') {
        conditions.push(`assigned_to_user_id IS NULL`);
      } else if (filters.assigned_to?.trim()) {
        params.push(filters.assigned_to.trim());
        conditions.push(`assigned_to_user_id = $${params.length}::uuid`);
      }
      if (filters.overdue === 'true') {
        conditions.push(`status NOT IN ('resolved', 'closed') AND due_at < NOW()`);
      }
      if (filters.search?.trim()) {
        params.push(`%${filters.search.trim()}%`);
        conditions.push(
          `(ticket_number ILIKE $${params.length} OR subject ILIKE $${params.length} OR requester_name ILIKE $${params.length} OR requester_email ILIKE $${params.length})`,
        );
      }

      const res = await client.query(
        `SELECT * FROM support_tickets WHERE ${conditions.join(' AND ')} ORDER BY last_activity_at DESC LIMIT 200`,
        params,
      );
      return res.rows;
    });
  }

  // =========================================================================
  // 3. TICKET DETAILS, CONVERSATIONS & SECURE ATTACHMENTS
  // =========================================================================

  async getTicketDetail(actor: SupportActor, tenantId: string | null, ticketId: string) {
    const staff = this.isSupportStaff(actor);
    return this.runScoped(actor, tenantId, async (client) => {
      const isGlobalAdmin = Boolean(actor.isPlatformOwner || actor.isSuperAdmin);
      const ticketRes = await client.query(
        isGlobalAdmin
          ? `SELECT * FROM support_tickets WHERE id = $1::uuid LIMIT 1`
          : `SELECT * FROM support_tickets WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        isGlobalAdmin ? [ticketId] : [ticketId, tenantId],
      );
      if (ticketRes.rows.length === 0) {
        throw new NotFoundException('Support ticket not found.');
      }
      const ticket = ticketRes.rows[0];
      if (!staff && ticket.requester_user_id !== actor.userId) {
        throw new ForbiddenException('You are not authorized to access this support ticket.');
      }

      const msgRes = await client.query(
        `SELECT id, ticket_id, author_user_id, author_name, author_role, body, is_internal_note, created_at
         FROM support_ticket_messages
         WHERE ticket_id = $1::uuid ${staff ? '' : 'AND is_internal_note = false'}
         ORDER BY created_at ASC`,
        [ticketId],
      );

      const attRes = await client.query(
        `SELECT id, ticket_id, message_id, file_name, mime_type, byte_size, is_internal, created_at
         FROM support_ticket_attachments
         WHERE ticket_id = $1::uuid ${staff ? '' : 'AND is_internal = false'}
         ORDER BY created_at ASC`,
        [ticketId],
      );

      return {
        ticket,
        messages: msgRes.rows,
        attachments: attRes.rows,
        can_manage: staff,
      };
    });
  }

  async addMessage(
    actor: SupportActor,
    tenantId: string | null,
    ticketId: string,
    input: { body: string; is_internal_note?: boolean },
    files: UploadedSupportFile[] = [],
  ) {
    const staff = this.isSupportStaff(actor);
    const isInternal = Boolean(input.is_internal_note);
    if (isInternal && !staff) {
      throw new ForbiddenException('Only authorized support staff can add private internal notes.');
    }
    const body = String(input.body || '').trim();
    if (!body) {
      throw new BadRequestException('Message body cannot be empty.');
    }

    const result = await this.runScoped(actor, tenantId, async (client) => {
      const isGlobalAdmin = Boolean(actor.isPlatformOwner || actor.isSuperAdmin);
      const ticketRes = await client.query(
        isGlobalAdmin
          ? `SELECT * FROM support_tickets WHERE id = $1::uuid LIMIT 1`
          : `SELECT * FROM support_tickets WHERE id = $1::uuid AND tenant_id = $2::uuid LIMIT 1`,
        isGlobalAdmin ? [ticketId] : [ticketId, tenantId],
      );
      if (ticketRes.rows.length === 0) {
        throw new NotFoundException('Support ticket not found.');
      }
      const ticket = ticketRes.rows[0];
      if (!staff && ticket.requester_user_id !== actor.userId) {
        throw new ForbiddenException('You are not authorized to reply to this ticket.');
      }

      const msgRes = await client.query(
        `INSERT INTO support_ticket_messages
         (ticket_id, tenant_id, author_user_id, author_name, author_role, body, is_internal_note)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7)
         RETURNING *`,
        [
          ticketId,
          ticket.tenant_id,
          actor.userId,
          actor.fullName || actor.email,
          actor.role || (staff ? 'Support Staff' : 'Requester'),
          body,
          isInternal,
        ],
      );

      const attachments = [];
      for (const file of files) {
        attachments.push(
          await this.storeAttachment(client, {
            ticketId,
            messageId: msgRes.rows[0].id,
            tenantId: ticket.tenant_id,
            userId: actor.userId,
            isInternal,
            file,
          }),
        );
      }

      let nextStatus = ticket.status;
      if (!isInternal) {
        if (staff && ticket.status === 'open') nextStatus = 'waiting_for_response';
        if (!staff && ticket.status === 'waiting_for_response') nextStatus = 'open';
      }

      await client.query(
        `UPDATE support_tickets SET status = $2, last_activity_at = NOW(), updated_at = NOW() WHERE id = $1::uuid`,
        [ticketId, nextStatus],
      );

      await this.recordAudit(client, {
        tenantId: ticket.tenant_id,
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role || 'User',
        action: isInternal ? 'SUPPORT_INTERNAL_NOTE_ADDED' : 'SUPPORT_TICKET_REPLY_ADDED',
        targetId: ticketId,
      });

      return { ticket, message: msgRes.rows[0], attachments };
    });

    if (!isInternal) {
      await this.dispatchTicketEmail(
        result.ticket.requester_email,
        result.ticket.ticket_number,
        `New Reply on "${result.ticket.subject}"`,
        `${actor.fullName || actor.email} replied:\n\n${body}`,
      );
    }

    return result;
  }

  async updateTicket(
    actor: SupportActor,
    tenantId: string | null,
    ticketId: string,
    input: {
      status?: SupportTicketStatus;
      priority?: SupportTicketPriority;
      assigned_to_user_id?: string | null;
    },
  ) {
    this.assertSupportStaff(actor, 'update or assign support tickets');
    if (input.status && !SUPPORT_TICKET_STATUSES.includes(input.status)) {
      throw new BadRequestException('Invalid ticket status.');
    }
    if (input.priority && !SUPPORT_TICKET_PRIORITIES.includes(input.priority)) {
      throw new BadRequestException('Invalid ticket priority.');
    }

    const updated = await this.runScoped(actor, tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM support_tickets WHERE id = $1::uuid LIMIT 1`,
        [ticketId],
      );
      if (existingRes.rows.length === 0) {
        throw new NotFoundException('Support ticket not found.');
      }
      const existing = existingRes.rows[0];

      let assignedName = existing.assigned_to_name;
      let assignedId = existing.assigned_to_user_id;
      let assignedEmail: string | null = null;

      if (input.assigned_to_user_id !== undefined) {
        if (!input.assigned_to_user_id) {
          assignedId = null;
          assignedName = null;
        } else {
          const userRes = await client.query(
            `SELECT u.id, u.full_name, u.email
             FROM users u
             LEFT JOIN tenant_memberships tm ON tm.user_id = u.id AND tm.tenant_id = $2::uuid AND tm.status = 'Active'
             WHERE u.id = $1::uuid AND (u.is_super_admin = true OR tm.id IS NOT NULL)
             LIMIT 1`,
            [input.assigned_to_user_id, existing.tenant_id],
          );
          if (userRes.rows.length === 0) {
            throw new BadRequestException('Assignee must be an active member of this workspace or platform support.');
          }
          assignedId = userRes.rows[0].id;
          assignedName = userRes.rows[0].full_name || userRes.rows[0].email;
          assignedEmail = userRes.rows[0].email;
        }
      }

      const nextStatus = input.status ?? existing.status;
      const nextPriority = input.priority ?? existing.priority;
      const resolvedAt =
        nextStatus === 'resolved' && !existing.resolved_at ? 'NOW()' : 'resolved_at';
      const closedAt =
        nextStatus === 'closed' && !existing.closed_at ? 'NOW()' : 'closed_at';

      const updRes = await client.query(
        `UPDATE support_tickets
         SET status = $2,
             priority = $3,
             assigned_to_user_id = $4::uuid,
             assigned_to_name = $5,
             resolved_at = ${resolvedAt},
             closed_at = ${closedAt},
             last_activity_at = NOW(),
             updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING *`,
        [ticketId, nextStatus, nextPriority, assignedId, assignedName],
      );

      await this.recordAudit(client, {
        tenantId: existing.tenant_id,
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role || 'Support Staff',
        action:
          nextStatus === 'resolved'
            ? 'SUPPORT_TICKET_RESOLVED'
            : input.assigned_to_user_id !== undefined
              ? 'SUPPORT_TICKET_ASSIGNED'
              : 'SUPPORT_TICKET_UPDATED',
        targetId: ticketId,
        metadata: { status: nextStatus, priority: nextPriority, assigned_to_user_id: assignedId },
      });

      return { ticket: updRes.rows[0], assignedEmail };
    });

    if (updated.assignedEmail) {
      await this.dispatchTicketEmail(
        updated.assignedEmail,
        updated.ticket.ticket_number,
        `Assigned to You: ${updated.ticket.subject}`,
        `Support ticket ${updated.ticket.ticket_number} has been assigned to you.`,
      );
    }
    if (input.status) {
      await this.dispatchTicketEmail(
        updated.ticket.requester_email,
        updated.ticket.ticket_number,
        `Status Updated: ${updated.ticket.status}`,
        `Your ticket ${updated.ticket.ticket_number} status is now "${updated.ticket.status}".`,
      );
    }

    return updated.ticket;
  }

  async downloadAttachment(
    actor: SupportActor,
    tenantId: string | null,
    ticketId: string,
    attachmentId: string,
  ) {
    const staff = this.isSupportStaff(actor);
    const meta = await this.runScoped(actor, tenantId, async (client) => {
      const ticketRes = await client.query(
        `SELECT id, requester_user_id FROM support_tickets WHERE id = $1::uuid LIMIT 1`,
        [ticketId],
      );
      if (ticketRes.rows.length === 0) {
        throw new NotFoundException('Support ticket not found.');
      }
      if (!staff && ticketRes.rows[0].requester_user_id !== actor.userId) {
        throw new ForbiddenException('You are not authorized to access this attachment.');
      }
      const attRes = await client.query(
        `SELECT * FROM support_ticket_attachments WHERE id = $1::uuid AND ticket_id = $2::uuid LIMIT 1`,
        [attachmentId, ticketId],
      );
      if (attRes.rows.length === 0) {
        throw new NotFoundException('Attachment not found.');
      }
      if (attRes.rows[0].is_internal && !staff) {
        throw new ForbiddenException('Private internal attachments are restricted to support staff.');
      }
      return attRes.rows[0];
    });

    const parts = String(meta.storage_key || '').split('|');
    const [provider, bucket, key] =
      parts.length >= 3
        ? [parts[0], parts[1], parts.slice(2).join('|')]
        : ['local_private', 'local-private-vault', meta.storage_key];
    const buffer = await this.storageService.getPrivateObjectBuffer(provider, bucket, key);
    return {
      buffer,
      fileName: meta.file_name,
      mimeType: meta.mime_type,
    };
  }

  async listAssignableStaff(actor: SupportActor, tenantId: string | null) {
    this.assertSupportStaff(actor, 'list support staff');
    return this.runScoped(actor, tenantId, async (client) => {
      const res = await client.query(
        `SELECT DISTINCT u.id, u.full_name, u.email, r.name AS role_name
         FROM users u
         LEFT JOIN tenant_memberships tm ON tm.user_id = u.id AND tm.status = 'Active'
         LEFT JOIN roles r ON r.id = tm.role_id
         WHERE u.is_super_admin = true
            OR (tm.tenant_id = COALESCE($1::uuid, tm.tenant_id) AND r.name IN ('Company Admin', 'HR Manager'))
         ORDER BY u.full_name ASC`,
        [tenantId],
      );
      return res.rows;
    });
  }

  // =========================================================================
  // 4. KNOWLEDGE BASE & FEATURE REQUESTS
  // =========================================================================

  async listKbArticles(
    actor: SupportActor,
    tenantId: string | null,
    filters: { search?: string; category?: string } = {},
  ) {
    const staff = this.isSupportStaff(actor);
    return this.runScoped(actor, tenantId, async (client) => {
      const conditions: string[] = [staff ? '1=1' : 'is_published = true'];
      const params: any[] = [];
      if (filters.category?.trim() && filters.category !== 'All') {
        params.push(filters.category.trim());
        conditions.push(`category = $${params.length}`);
      }
      if (filters.search?.trim()) {
        params.push(`%${filters.search.trim()}%`);
        conditions.push(
          `(title ILIKE $${params.length} OR summary ILIKE $${params.length} OR content ILIKE $${params.length})`,
        );
      }
      const res = await client.query(
        `SELECT * FROM support_kb_articles WHERE ${conditions.join(' AND ')} ORDER BY updated_at DESC LIMIT 200`,
        params,
      );
      return res.rows;
    });
  }

  async createKbArticle(
    actor: SupportActor,
    tenantId: string | null,
    input: { title: string; category: string; summary?: string; content: string; is_published?: boolean },
  ) {
    this.assertSupportStaff(actor, 'manage knowledge base articles');
    const title = String(input.title || '').trim();
    const content = String(input.content || '').trim();
    if (!title || !content) {
      throw new BadRequestException('Article title and content are required.');
    }
    const slugBase = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
    const slug = `${slugBase || 'article'}-${crypto.randomBytes(2).toString('hex')}`;
    const scopedTenant = actor.isPlatformOwner || actor.isSuperAdmin ? null : (tenantId || actor.tenantId || null);

    return this.runScoped(actor, tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO support_kb_articles (tenant_id, title, slug, category, summary, content, is_published, author_user_id)
         VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8::uuid)
         RETURNING *`,
        [
          scopedTenant,
          title,
          slug,
          String(input.category || 'General').trim(),
          String(input.summary || '').trim(),
          content,
          input.is_published !== false,
          actor.userId,
        ],
      );
      return res.rows[0];
    });
  }

  async listFeatureRequests(actor: SupportActor, tenantId: string | null) {
    return this.runScoped(actor, tenantId, async (client) => {
      const res = await client.query(
        `SELECT * FROM support_feature_requests ORDER BY votes_count DESC, created_at DESC`,
      );
      return res.rows;
    });
  }

  async createFeatureRequest(
    actor: SupportActor,
    tenantId: string | null,
    input: { title: string; description: string; category?: string },
  ) {
    const effectiveTenantId = tenantId || actor.tenantId;
    if (!effectiveTenantId) {
      throw new BadRequestException('Workspace tenant context is required.');
    }
    const title = String(input.title || '').trim();
    const description = String(input.description || '').trim();
    if (title.length < 3 || description.length < 5) {
      throw new BadRequestException('Feature request title and description are required.');
    }

    return this.runScoped(actor, effectiveTenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO support_feature_requests
         (tenant_id, submitted_by_user_id, requester_name, requester_email, title, description, category)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          effectiveTenantId,
          actor.userId,
          actor.fullName || actor.email,
          actor.email,
          title,
          description,
          String(input.category || 'Workflow').trim(),
        ],
      );
      return res.rows[0];
    });
  }

  async reviewFeatureRequest(
    actor: SupportActor,
    tenantId: string | null,
    requestId: string,
    input: { status: FeatureRequestStatus; admin_notes?: string },
  ) {
    this.assertSupportStaff(actor, 'review feature requests');
    if (!FEATURE_REQUEST_STATUSES.includes(input.status)) {
      throw new BadRequestException('Invalid feature request status.');
    }
    return this.runScoped(actor, tenantId, async (client) => {
      const res = await client.query(
        `UPDATE support_feature_requests
         SET status = $2, admin_notes = $3, reviewed_by_user_id = $4::uuid, updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING *`,
        [requestId, input.status, input.admin_notes?.trim() || null, actor.userId],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Feature request not found.');
      }
      return res.rows[0];
    });
  }
}
