import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { EmailService } from '../notifications/email.service';

@Injectable()
export class OperationsService {
  constructor(
    private readonly db: DatabaseService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  async getDashboard(tenantId: string, filters: { fromDate?: string; toDate?: string } = {}) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const [
        upcomingRes,
        onboardingCountsRes,
        probationRes,
        tasksRes,
        expiringDocsRes,
        openNotesRes,
      ] = await Promise.all([
        client.query(
          `SELECT o.id AS onboarding_id, o.status AS onboarding_status,
                  COALESCE(o.rescheduled_joining_date, o.joining_date, e.joining_date) AS effective_joining_date,
                  o.rescheduled_joining_date,
                  e.id AS employee_id, e.employee_code, e.full_name, e.email, e.department, e.designation
           FROM employee_records e
           LEFT JOIN employee_onboardings o ON o.employee_id = e.id
           WHERE e.tenant_id = $1::uuid
             AND e.employment_status <> 'Archived'
             AND COALESCE(o.rescheduled_joining_date, o.joining_date, e.joining_date) IS NOT NULL
             AND ($2::date IS NULL OR COALESCE(o.rescheduled_joining_date, o.joining_date, e.joining_date) >= $2::date)
             AND ($3::date IS NULL OR COALESCE(o.rescheduled_joining_date, o.joining_date, e.joining_date) <= $3::date)
           ORDER BY effective_joining_date ASC`,
          [tenantId, filters.fromDate || null, filters.toDate || null],
        ),
        client.query(
          `SELECT status, COUNT(*)::int AS cnt
           FROM employee_onboardings
           WHERE tenant_id = $1::uuid
           GROUP BY status`,
          [tenantId],
        ),
        client.query(
          `SELECT id, employee_code, full_name, department, designation, probation_start_date, probation_end_date, probation_status
           FROM employee_records
           WHERE tenant_id = $1::uuid
             AND employment_status <> 'Archived'
             AND probation_end_date IS NOT NULL
             AND probation_status IN ('Not Started', 'In Progress', 'Extended')
             AND probation_end_date <= (CURRENT_DATE + INTERVAL '30 days')
           ORDER BY probation_end_date ASC`,
          [tenantId],
        ),
        client.query(
          `SELECT COUNT(*) FILTER (WHERE status IN ('open', 'in_progress'))::int AS open_tasks,
                  COUNT(*) FILTER (WHERE status IN ('open', 'in_progress') AND due_date IS NOT NULL AND due_date < CURRENT_DATE)::int AS overdue_tasks,
                  COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_tasks
           FROM operational_tasks
           WHERE tenant_id = $1::uuid`,
          [tenantId],
        ),
        client.query(
          `SELECT v.id, v.title, v.category, v.expiry_date, v.owner_type, e.full_name AS employee_name
           FROM vault_documents v
           LEFT JOIN employee_records e ON e.id = v.employee_id
           WHERE v.tenant_id = $1::uuid
             AND v.deleted_at IS NULL
             AND v.expiry_date IS NOT NULL
             AND v.expiry_date <= (CURRENT_DATE + INTERVAL '30 days')
           ORDER BY v.expiry_date ASC`,
          [tenantId],
        ),
        client.query(
          `SELECT COUNT(*) FILTER (WHERE status IN ('Open', 'Assigned', 'In Progress'))::int AS open_queries
           FROM operational_notes
           WHERE tenant_id = $1::uuid`,
          [tenantId],
        ),
      ]);

      const now = new Date();
      const in7Days = new Date(now.getTime() + 7 * 86400_000).toISOString().slice(0, 10);
      const in30Days = new Date(now.getTime() + 30 * 86400_000).toISOString().slice(0, 10);
      const today = now.toISOString().slice(0, 10);

      const joiners = upcomingRes.rows;
      const weeklyJoiners = joiners.filter(
        (j) =>
          j.effective_joining_date &&
          String(j.effective_joining_date).slice(0, 10) >= today &&
          String(j.effective_joining_date).slice(0, 10) <= in7Days &&
          j.onboarding_status !== 'Cancelled',
      );
      const monthlyJoiners = joiners.filter(
        (j) =>
          j.effective_joining_date &&
          String(j.effective_joining_date).slice(0, 10) >= today &&
          String(j.effective_joining_date).slice(0, 10) <= in30Days &&
          j.onboarding_status !== 'Cancelled',
      );

      const statusCounts: Record<string, number> = {};
      for (const row of onboardingCountsRes.rows) {
        statusCounts[row.status] = Number(row.cnt || 0);
      }

      return {
        summary: {
          upcoming_weekly_joiners: weeklyJoiners.length,
          upcoming_monthly_joiners: monthlyJoiners.length,
          awaiting_documents: statusCounts['Awaiting Documents'] || 0,
          awaiting_verification: statusCounts['Awaiting Verification'] || 0,
          confirmed_joined: statusCounts['Joined'] || 0,
          cancelled_joinings: statusCounts['Cancelled'] || 0,
          probation_ending_soon: probationRes.rows.length,
          open_tasks: tasksRes.rows[0]?.open_tasks || 0,
          overdue_tasks: tasksRes.rows[0]?.overdue_tasks || 0,
          completed_tasks: tasksRes.rows[0]?.completed_tasks || 0,
          expiring_documents: expiringDocsRes.rows.length,
          open_queries: openNotesRes.rows[0]?.open_queries || 0,
        },
        upcoming_joiners: joiners,
        weekly_joiners: weeklyJoiners,
        monthly_joiners: monthlyJoiners,
        probation_ending_soon: probationRes.rows,
        expiring_documents: expiringDocsRes.rows,
      };
    });
  }

  async listTasks(
    tenantId: string,
    filters: {
      status?: string;
      category?: string;
      priority?: string;
      overdueOnly?: boolean;
      employeeId?: string;
    } = {},
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const params: any[] = [tenantId];
      const where: string[] = ['t.tenant_id = $1::uuid'];
      if (filters.status) {
        params.push(filters.status);
        where.push(`t.status = $${params.length}`);
      }
      if (filters.category) {
        params.push(filters.category);
        where.push(`t.category = $${params.length}`);
      }
      if (filters.priority) {
        params.push(filters.priority);
        where.push(`t.priority = $${params.length}`);
      }
      if (filters.employeeId) {
        params.push(filters.employeeId);
        where.push(`t.employee_id = $${params.length}::uuid`);
      }
      if (filters.overdueOnly) {
        where.push(`t.status IN ('open', 'in_progress') AND t.due_date IS NOT NULL AND t.due_date < CURRENT_DATE`);
      }

      const res = await client.query(
        `SELECT t.*,
                e.full_name AS employee_name,
                e.employee_code,
                a.agreement_number,
                (t.status IN ('open', 'in_progress') AND t.due_date IS NOT NULL AND t.due_date < CURRENT_DATE) AS is_overdue
         FROM operational_tasks t
         LEFT JOIN employee_records e ON e.id = t.employee_id
         LEFT JOIN agreements a ON a.id = t.agreement_id
         WHERE ${where.join(' AND ')}
         ORDER BY t.due_date ASC NULLS LAST, t.created_at DESC`,
        params,
      );
      return res.rows;
    });
  }

  async createTask(
    tenantId: string,
    user: any,
    dto: {
      title: string;
      description?: string;
      category?: string;
      priority?: string;
      due_date?: string;
      assigned_to_user_id?: string;
      assigned_to_name?: string;
      employee_id?: string;
      agreement_id?: string;
      onboarding_id?: string;
      client_name?: string;
    },
    ip?: string,
  ) {
    if (!dto.title?.trim()) {
      throw new BadRequestException('Task title is required.');
    }
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO operational_tasks (
           tenant_id, title, description, category, priority, due_date,
           assigned_to_user_id, assigned_to_name, employee_id, agreement_id,
           onboarding_id, client_name, created_by
         ) VALUES (
           $1::uuid, $2, $3, $4, $5, $6::date,
           $7::uuid, $8, $9::uuid, $10::uuid,
           $11::uuid, $12, $13::uuid
         )
         RETURNING *`,
        [
          tenantId,
          dto.title.trim(),
          dto.description?.trim() || '',
          dto.category?.trim() || 'general',
          dto.priority || 'medium',
          dto.due_date || null,
          dto.assigned_to_user_id || null,
          dto.assigned_to_name?.trim() || null,
          dto.employee_id || null,
          dto.agreement_id || null,
          dto.onboarding_id || null,
          dto.client_name?.trim() || null,
          user?.id || null,
        ],
      );
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'OPERATIONAL_TASK_CREATED', 'operational_task', $4, $5::uuid, $6::jsonb, $7)`,
        [
          user?.id || null,
          user?.email || 'system@gsign.in',
          user?.role || 'System',
          res.rows[0].id,
          tenantId,
          JSON.stringify({ title: dto.title.trim(), category: dto.category || 'general' }),
          ip || null,
        ],
      );
      return res.rows[0];
    });
  }

  async updateTask(
    tenantId: string,
    user: any,
    id: string,
    dto: {
      status?: string;
      priority?: string;
      due_date?: string;
      assigned_to_user_id?: string;
      assigned_to_name?: string;
    },
    ip?: string,
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const isCompleted = dto.status === 'completed';
      const res = await client.query(
        `UPDATE operational_tasks
         SET status = COALESCE($3, status),
             priority = COALESCE($4, priority),
             due_date = COALESCE($5::date, due_date),
             assigned_to_user_id = COALESCE($6::uuid, assigned_to_user_id),
             assigned_to_name = COALESCE($7, assigned_to_name),
             completed_at = CASE WHEN $8 THEN COALESCE(completed_at, NOW()) ELSE completed_at END,
             completed_by_name = CASE WHEN $8 THEN COALESCE(completed_by_name, $9) ELSE completed_by_name END,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [
          tenantId,
          id,
          dto.status || null,
          dto.priority || null,
          dto.due_date || null,
          dto.assigned_to_user_id || null,
          dto.assigned_to_name?.trim() || null,
          isCompleted,
          user?.fullName || user?.email || 'Team Member',
        ],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Operational task not found.');
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'OPERATIONAL_TASK_UPDATED', 'operational_task', $4, $5::uuid, $6::jsonb, $7)`,
        [
          user?.id || null,
          user?.email || 'system@gsign.in',
          user?.role || 'System',
          id,
          tenantId,
          JSON.stringify({ status: dto.status || null }),
          ip || null,
        ],
      );
      return res.rows[0];
    });
  }

  async exportTasksCsv(tenantId: string): Promise<string> {
    const tasks = await this.listTasks(tenantId);
    const header = 'ID,Title,Category,Priority,Status,Due Date,Overdue,Assigned To,Employee,Client';
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = tasks.map((t) =>
      [
        t.id,
        t.title,
        t.category,
        t.priority,
        t.status,
        t.due_date ? String(t.due_date).slice(0, 10) : '',
        t.is_overdue ? 'Yes' : 'No',
        t.assigned_to_name || '',
        t.employee_name || '',
        t.client_name || '',
      ]
        .map(esc)
        .join(','),
    );
    return [header, ...rows].join('\n');
  }

  // --- OPERATIONAL NOTES, COMMENTS & QUERY MANAGEMENT ---

  async listNotes(
    tenantId: string,
    filters: {
      target_type?: string;
      target_id?: string;
      note_kind?: string;
      status?: string;
      search?: string;
    } = {},
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const params: any[] = [tenantId];
      const where: string[] = ['tenant_id = $1::uuid'];
      if (filters.target_type) {
        params.push(filters.target_type);
        where.push(`target_type = $${params.length}`);
      }
      if (filters.target_id) {
        params.push(filters.target_id);
        where.push(`target_id = $${params.length}`);
      }
      if (filters.note_kind) {
        params.push(filters.note_kind);
        where.push(`note_kind = $${params.length}`);
      }
      if (filters.status) {
        params.push(filters.status);
        where.push(`status = $${params.length}`);
      }
      if (filters.search?.trim()) {
        params.push(`%${filters.search.trim().toLowerCase()}%`);
        const idx = params.length;
        where.push(`(LOWER(body) LIKE $${idx} OR LOWER(COALESCE(title, '')) LIKE $${idx})`);
      }

      const res = await client.query(
        `SELECT * FROM operational_notes
         WHERE ${where.join(' AND ')}
         ORDER BY created_at DESC
         LIMIT 500`,
        params,
      );
      return res.rows;
    });
  }

  async createNote(
    tenantId: string,
    user: any,
    dto: {
      target_type: 'employee' | 'agreement' | 'onboarding' | 'client' | 'vault_document';
      target_id: string;
      parent_note_id?: string;
      note_kind?: 'note' | 'comment' | 'query';
      title?: string;
      body: string;
      priority?: 'low' | 'medium' | 'high' | 'urgent';
      assigned_to_user_id?: string;
      assigned_to_name?: string;
      follow_up_date?: string;
    },
    ip?: string,
  ) {
    if (!dto.body?.trim()) {
      throw new BadRequestException('Note or comment body is required.');
    }
    const status = dto.assigned_to_user_id || dto.assigned_to_name ? 'Assigned' : 'Open';

    const created = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO operational_notes (
           tenant_id, target_type, target_id, parent_note_id, note_kind,
           title, body, status, priority, assigned_to_user_id, assigned_to_name,
           follow_up_date, author_user_id, author_name, author_role, is_private
         ) VALUES (
           $1::uuid, $2, $3, $4::uuid, $5,
           $6, $7, $8, $9, $10::uuid, $11,
           $12::date, $13::uuid, $14, $15, true
         )
         RETURNING *`,
        [
          tenantId,
          dto.target_type,
          dto.target_id,
          dto.parent_note_id || null,
          dto.note_kind || 'note',
          dto.title?.trim() || null,
          dto.body.trim(),
          status,
          dto.priority || 'medium',
          dto.assigned_to_user_id || null,
          dto.assigned_to_name?.trim() || null,
          dto.follow_up_date || null,
          user?.id || null,
          user?.fullName || user?.email || 'Team Member',
          user?.role || 'Company Staff',
        ],
      );

      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'OPERATIONAL_NOTE_CREATED', $4, $5, $6::uuid, $7::jsonb, $8)`,
        [
          user?.id || null,
          user?.email || 'system@gsign.in',
          user?.role || 'System',
          dto.target_type,
          dto.target_id,
          tenantId,
          JSON.stringify({ note_id: res.rows[0].id, note_kind: dto.note_kind || 'note' }),
          ip || null,
        ],
      );

      let assigneeEmail: string | null = null;
      if (dto.assigned_to_user_id) {
        const uRes = await client.query(`SELECT email FROM users WHERE id = $1::uuid LIMIT 1`, [
          dto.assigned_to_user_id,
        ]);
        assigneeEmail = uRes.rows[0]?.email || null;
      }

      return { note: res.rows[0], assigneeEmail };
    });

    if (this.emailService && created.assigneeEmail) {
      await this.emailService
        .sendNotification({
          template: 'agreement_sent',
          to: created.assigneeEmail,
          tenantId,
          idempotencyKey: `ops_note_assign:${created.note.id}`,
          payload: {
            recipientName: dto.assigned_to_name || created.assigneeEmail,
            agreementTitle: `Internal ${dto.note_kind || 'note'}: ${dto.title || dto.target_type}`,
            agreementNumber: dto.target_id,
            signingUrl: 'https://www.gsign.in',
            expiresAtText: dto.follow_up_date || 'As soon as possible',
          },
          safeMetadata: { note_id: created.note.id },
        })
        .catch(() => {});
    }

    return created.note;
  }

  async updateNote(
    tenantId: string,
    user: any,
    id: string,
    dto: {
      status?: 'Open' | 'Assigned' | 'In Progress' | 'Resolved' | 'Closed';
      priority?: 'low' | 'medium' | 'high' | 'urgent';
      assigned_to_user_id?: string;
      assigned_to_name?: string;
      follow_up_date?: string;
      body?: string;
    },
    ip?: string,
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE operational_notes
         SET status = COALESCE($3, status),
             priority = COALESCE($4, priority),
             assigned_to_user_id = COALESCE($5::uuid, assigned_to_user_id),
             assigned_to_name = COALESCE($6, assigned_to_name),
             follow_up_date = COALESCE($7::date, follow_up_date),
             body = COALESCE($8, body),
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [
          tenantId,
          id,
          dto.status || null,
          dto.priority || null,
          dto.assigned_to_user_id || null,
          dto.assigned_to_name?.trim() || null,
          dto.follow_up_date || null,
          dto.body?.trim() || null,
        ],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Operational note not found.');
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'OPERATIONAL_NOTE_UPDATED', 'operational_note', $4, $5::uuid, $6::jsonb, $7)`,
        [
          user?.id || null,
          user?.email || 'system@gsign.in',
          user?.role || 'System',
          id,
          tenantId,
          JSON.stringify({ status: dto.status || null }),
          ip || null,
        ],
      );
      return res.rows[0];
    });
  }
}
