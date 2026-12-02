import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../database/database.service';
import { EmailService } from '../notifications/email.service';
import { VaultService } from '../vault/vault.service';

@Injectable()
export class OnboardingService {
  constructor(
    private readonly db: DatabaseService,
    private readonly vaultService: VaultService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  private hashToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  async createOnboarding(
    tenantId: string,
    user: any,
    dto: {
      employee_id: string;
      joining_date?: string;
      reviewer_user_id?: string;
      reviewer_name?: string;
      required_categories?: string[];
    },
    originUrl = 'https://www.gsign.in',
    ip?: string,
  ) {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 14 * 24 * 3600 * 1000);
    const categories =
      Array.isArray(dto.required_categories) && dto.required_categories.length > 0
        ? dto.required_categories
        : ['Identity documents', 'Address proof', 'PAN and tax documents', 'Educational certificates'];

    const created = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const empRes = await client.query(
        `SELECT * FROM employee_records WHERE tenant_id = $1::uuid AND id = $2::uuid LIMIT 1`,
        [tenantId, dto.employee_id],
      );
      const emp = empRes.rows[0];
      if (!emp) {
        throw new NotFoundException('Employee record not found.');
      }

      const dup = await client.query(
        `SELECT id FROM employee_onboardings WHERE tenant_id = $1::uuid AND employee_id = $2::uuid LIMIT 1`,
        [tenantId, dto.employee_id],
      );
      if (dup.rows.length > 0) {
        throw new ConflictException('Onboarding workflow already exists for this employee.');
      }

      const joiningDate = dto.joining_date || emp.joining_date || null;
      const onbRes = await client.query(
        `INSERT INTO employee_onboardings (
           tenant_id, employee_id, offer_agreement_id, status, joining_date,
           reviewer_user_id, reviewer_name, portal_token_hash, portal_token_expires_at,
           required_categories
         ) VALUES (
           $1::uuid, $2::uuid, $3::uuid, 'Awaiting Documents', $4::date,
           $5::uuid, $6, $7, $8::timestamptz, $9::jsonb
         )
         RETURNING *`,
        [
          tenantId,
          emp.id,
          emp.offer_agreement_id || null,
          joiningDate,
          dto.reviewer_user_id || user?.id || null,
          dto.reviewer_name || user?.fullName || user?.email || 'HR Reviewer',
          tokenHash,
          expiresAt,
          JSON.stringify(categories),
        ],
      );
      const onboarding = onbRes.rows[0];

      const tasks: any[] = [];
      for (const cat of categories) {
        const tRes = await client.query(
          `INSERT INTO onboarding_tasks (
             tenant_id, onboarding_id, title, description, task_type,
             required_category, is_required, is_employee_task, status, due_date
           ) VALUES (
             $1::uuid, $2::uuid, $3, $4, 'document_upload',
             $5, true, true, 'pending', $6::date
           )
           RETURNING *`,
          [
            tenantId,
            onboarding.id,
            `Upload ${cat}`,
            `Submit valid ${cat} in the onboarding portal.`,
            cat,
            joiningDate,
          ],
        );
        tasks.push(tRes.rows[0]);
      }

      const hrVerifyRes = await client.query(
        `INSERT INTO onboarding_tasks (
           tenant_id, onboarding_id, title, description, task_type,
           is_required, is_employee_task, status, due_date
         ) VALUES (
           $1::uuid, $2::uuid, 'HR Document Verification & Joining Readiness',
           'Verify submitted documents and confirm joining readiness.',
           'verification', true, false, 'pending', $3::date
         )
         RETURNING *`,
        [tenantId, onboarding.id, joiningDate],
      );
      tasks.push(hrVerifyRes.rows[0]);

      await client.query(
        `UPDATE employee_records
         SET employment_status = 'Onboarding',
             joining_date = COALESCE($3::date, joining_date),
             updated_at = NOW()
         WHERE id = $2::uuid AND tenant_id = $1::uuid`,
        [tenantId, emp.id, joiningDate],
      );

      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'ONBOARDING_CREATED', 'onboarding', $4, $5::uuid, $6::jsonb, $7)`,
        [
          user?.id || null,
          user?.email || 'system@gsign.in',
          user?.role || 'System',
          onboarding.id,
          tenantId,
          JSON.stringify({ employee_id: emp.id, employee_code: emp.employee_code }),
          ip || null,
        ],
      );

      return { onboarding, employee: emp, tasks };
    });

    const cleanOrigin = originUrl.replace(/\/+$/, '');
    const portalUrl = `${cleanOrigin}/?onboarding_token=${rawToken}`;

    if (this.emailService && created.employee?.email) {
      await this.emailService
        .sendNotification({
          template: 'agreement_sent',
          to: created.employee.email,
          tenantId,
          idempotencyKey: `onboarding_invite:${created.onboarding.id}:${tokenHash.slice(0, 12)}`,
          payload: {
            recipientName: created.employee.full_name,
            agreementTitle: 'Employee Onboarding & Document Portal',
            agreementNumber: created.employee.employee_code,
            signingUrl: portalUrl,
            expiresAtText: expiresAt.toUTCString(),
          },
          safeMetadata: { employee_code: created.employee.employee_code },
        })
        .catch(() => {});
    }

    return {
      onboarding: created.onboarding,
      tasks: created.tasks,
      portal_token: rawToken,
      portal_url: portalUrl,
    };
  }

  async listOnboardings(tenantId: string, filters: { status?: string; search?: string } = {}) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const params: any[] = [tenantId];
      const where: string[] = ['o.tenant_id = $1::uuid'];
      if (filters.status) {
        params.push(filters.status);
        where.push(`o.status = $${params.length}`);
      }
      if (filters.search?.trim()) {
        params.push(`%${filters.search.trim().toLowerCase()}%`);
        const idx = params.length;
        where.push(
          `(LOWER(e.full_name) LIKE $${idx} OR LOWER(e.email) LIKE $${idx} OR LOWER(e.employee_code) LIKE $${idx})`,
        );
      }

      const res = await client.query(
        `SELECT o.*,
                e.full_name AS employee_name,
                e.email AS employee_email,
                e.employee_code,
                e.department,
                e.designation,
                (SELECT COUNT(*)::int FROM onboarding_tasks t WHERE t.onboarding_id = o.id) AS total_tasks,
                (SELECT COUNT(*)::int FROM onboarding_tasks t WHERE t.onboarding_id = o.id AND t.status = 'completed') AS completed_tasks
         FROM employee_onboardings o
         JOIN employee_records e ON e.id = o.employee_id
         WHERE ${where.join(' AND ')}
         ORDER BY o.created_at DESC`,
        params,
      );
      return res.rows;
    });
  }

  async getOnboarding(tenantId: string, id: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT o.*, e.full_name AS employee_name, e.email AS employee_email, e.employee_code, e.department, e.designation
         FROM employee_onboardings o
         JOIN employee_records e ON e.id = o.employee_id
         WHERE o.tenant_id = $1::uuid AND o.id = $2::uuid
         LIMIT 1`,
        [tenantId, id],
      );
      const onboarding = res.rows[0];
      if (!onboarding) {
        throw new NotFoundException('Onboarding record not found.');
      }

      const [tasksRes, docsRes] = await Promise.all([
        client.query(
          `SELECT * FROM onboarding_tasks WHERE onboarding_id = $1::uuid ORDER BY created_at ASC`,
          [id],
        ),
        client.query(
          `SELECT id, category, title, file_name, verification_status, reviewer_comment, expiry_date, created_at
           FROM vault_documents
           WHERE tenant_id = $1::uuid AND employee_id = $2::uuid AND deleted_at IS NULL
           ORDER BY created_at DESC`,
          [tenantId, onboarding.employee_id],
        ),
      ]);

      return {
        onboarding,
        tasks: tasksRes.rows,
        documents: docsRes.rows,
      };
    });
  }

  async updateOnboarding(
    tenantId: string,
    user: any,
    id: string,
    dto: {
      status?: string;
      joining_date?: string;
      rescheduled_joining_date?: string;
      cancelled_reason?: string;
      reviewer_user_id?: string;
      reviewer_name?: string;
    },
    ip?: string,
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM employee_onboardings WHERE tenant_id = $1::uuid AND id = $2::uuid FOR UPDATE`,
        [tenantId, id],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new NotFoundException('Onboarding record not found.');
      }

      const nextStatus = dto.status || existing.status;
      const isJoined = nextStatus === 'Joined';
      const isCancelled = nextStatus === 'Cancelled';

      const res = await client.query(
        `UPDATE employee_onboardings
         SET status = $3,
             joining_date = COALESCE($4::date, joining_date),
             rescheduled_joining_date = COALESCE($5::date, rescheduled_joining_date),
             cancelled_reason = COALESCE($6, cancelled_reason),
             reviewer_user_id = COALESCE($7::uuid, reviewer_user_id),
             reviewer_name = COALESCE($8, reviewer_name),
             joined_at = CASE WHEN $9 THEN COALESCE(joined_at, NOW()) ELSE joined_at END,
             completed_at = CASE WHEN $9 THEN COALESCE(completed_at, NOW()) ELSE completed_at END,
             portal_token_revoked_at = CASE WHEN $10 THEN COALESCE(portal_token_revoked_at, NOW()) ELSE portal_token_revoked_at END,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [
          tenantId,
          id,
          nextStatus,
          dto.joining_date || null,
          dto.rescheduled_joining_date || null,
          dto.cancelled_reason?.trim() || null,
          dto.reviewer_user_id || null,
          dto.reviewer_name?.trim() || null,
          isJoined,
          isCancelled,
        ],
      );

      if (isJoined) {
        await client.query(
          `UPDATE employee_records
           SET employment_status = CASE WHEN probation_end_date IS NOT NULL THEN 'On Probation' ELSE 'Active' END,
               joining_date = COALESCE($3::date, joining_date, CURRENT_DATE),
               updated_at = NOW()
           WHERE tenant_id = $1::uuid AND id = $2::uuid`,
          [tenantId, existing.employee_id, dto.rescheduled_joining_date || dto.joining_date || null],
        );
      } else if (isCancelled) {
        await client.query(
          `UPDATE employee_records
           SET employment_status = 'Exited', updated_at = NOW()
           WHERE tenant_id = $1::uuid AND id = $2::uuid`,
          [tenantId, existing.employee_id],
        );
      } else if (dto.rescheduled_joining_date) {
        await client.query(
          `UPDATE employee_records
           SET joining_date = $3::date, updated_at = NOW()
           WHERE tenant_id = $1::uuid AND id = $2::uuid`,
          [tenantId, existing.employee_id, dto.rescheduled_joining_date],
        );
      }

      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'ONBOARDING_UPDATED', 'onboarding', $4, $5::uuid, $6::jsonb, $7)`,
        [
          user?.id || null,
          user?.email || 'system@gsign.in',
          user?.role || 'System',
          id,
          tenantId,
          JSON.stringify({ status: nextStatus, rescheduled_joining_date: dto.rescheduled_joining_date || null }),
          ip || null,
        ],
      );

      return res.rows[0];
    });
  }

  async completeTask(
    tenantId: string,
    user: any,
    onboardingId: string,
    taskId: string,
    status: 'pending' | 'submitted' | 'completed' | 'skipped',
    ip?: string,
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE onboarding_tasks
         SET status = $4,
             completed_at = CASE WHEN $4 = 'completed' THEN NOW() ELSE NULL END,
             completed_by_name = CASE WHEN $4 = 'completed' THEN $5 ELSE NULL END,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND onboarding_id = $2::uuid AND id = $3::uuid
         RETURNING *`,
        [tenantId, onboardingId, taskId, status, user?.fullName || user?.email || 'HR Reviewer'],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Onboarding task not found.');
      }

      const allTasks = await client.query(
        `SELECT status, is_required FROM onboarding_tasks WHERE onboarding_id = $1::uuid`,
        [onboardingId],
      );
      const allRequiredDone = allTasks.rows
        .filter((t) => t.is_required)
        .every((t) => t.status === 'completed' || t.status === 'skipped');

      if (allRequiredDone) {
        await client.query(
          `UPDATE employee_onboardings
           SET status = CASE WHEN status NOT IN ('Joined', 'Cancelled', 'On Hold') THEN 'Ready to Join' ELSE status END,
               updated_at = NOW()
           WHERE id = $1::uuid`,
          [onboardingId],
        );
      }

      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'ONBOARDING_TASK_UPDATED', 'onboarding', $4, $5::uuid, $6::jsonb, $7)`,
        [
          user?.id || null,
          user?.email || 'system@gsign.in',
          user?.role || 'System',
          onboardingId,
          tenantId,
          JSON.stringify({ task_id: taskId, status }),
          ip || null,
        ],
      );

      return res.rows[0];
    });
  }

  async revokePortalToken(tenantId: string, user: any, id: string, ip?: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE employee_onboardings
         SET portal_token_revoked_at = NOW(), updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING id, portal_token_revoked_at`,
        [tenantId, id],
      );
      if (!res.rows[0]) throw new NotFoundException('Onboarding record not found.');
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'ONBOARDING_TOKEN_REVOKED', 'onboarding', $4, $5::uuid, '{}'::jsonb, $6)`,
        [user?.id || null, user?.email || 'system@gsign.in', user?.role || 'System', id, tenantId, ip || null],
      );
      return res.rows[0];
    });
  }

  async regeneratePortalToken(tenantId: string, user: any, id: string, originUrl = 'https://www.gsign.in') {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 14 * 24 * 3600 * 1000);
    await this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE employee_onboardings
         SET portal_token_hash = $3,
             portal_token_expires_at = $4::timestamptz,
             portal_token_revoked_at = NULL,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING id`,
        [tenantId, id, tokenHash, expiresAt],
      );
      if (!res.rows[0]) throw new NotFoundException('Onboarding record not found.');
    });
    return {
      portal_token: rawToken,
      portal_url: `${originUrl.replace(/\/+$/, '')}/?onboarding_token=${rawToken}`,
      expires_at: expiresAt,
    };
  }

  // --- PUBLIC EMPLOYEE ONBOARDING PORTAL (NO GSIGN LOGIN/SUBSCRIPTION REQUIRED) ---

  private async resolvePortalRow(rawToken: string) {
    if (!rawToken || rawToken.trim().length < 8) {
      throw new NotFoundException('Invalid onboarding link.');
    }
    const tokenHash = this.hashToken(rawToken.trim());
    const row = await this.db.executeAsSuperAdmin(async (client) => {
      const res = await client.query(
        `SELECT o.*, e.full_name AS employee_name, e.email AS employee_email, e.employee_code,
                e.department, e.designation, t.name AS company_name
         FROM employee_onboardings o
         JOIN employee_records e ON e.id = o.employee_id
         JOIN tenants t ON t.id = o.tenant_id
         WHERE o.portal_token_hash = $1
         LIMIT 1`,
        [tokenHash],
      );
      return res.rows[0] || null;
    });

    if (!row) {
      throw new NotFoundException('Onboarding link is invalid.');
    }
    if (row.portal_token_revoked_at || row.status === 'Cancelled') {
      throw new ForbiddenException('This onboarding link has been revoked or cancelled.');
    }
    if (row.portal_token_expires_at && new Date(row.portal_token_expires_at).getTime() < Date.now()) {
      throw new BadRequestException('This onboarding link has expired.');
    }
    return row;
  }

  async getPortalByToken(rawToken: string) {
    const row = await this.resolvePortalRow(rawToken);
    return this.db.executeWithTenantContext(row.tenant_id, async (client) => {
      const [tasksRes, docsRes] = await Promise.all([
        client.query(
          `SELECT id, title, description, task_type, required_category, is_required, is_employee_task, status, due_date, completed_at
           FROM onboarding_tasks
           WHERE onboarding_id = $1::uuid
           ORDER BY created_at ASC`,
          [row.id],
        ),
        client.query(
          `SELECT id, category, title, file_name, verification_status, reviewer_comment, created_at
           FROM vault_documents
           WHERE tenant_id = $1::uuid AND employee_id = $2::uuid AND deleted_at IS NULL
           ORDER BY created_at DESC`,
          [row.tenant_id, row.employee_id],
        ),
      ]);

      return {
        onboarding: {
          id: row.id,
          status: row.status,
          joining_date: row.rescheduled_joining_date || row.joining_date,
          required_categories: row.required_categories,
        },
        employee: {
          full_name: row.employee_name,
          email: row.employee_email,
          employee_code: row.employee_code,
          department: row.department,
          designation: row.designation,
        },
        company_name: row.company_name,
        tasks: tasksRes.rows,
        submitted_documents: docsRes.rows,
      };
    });
  }

  async portalUploadDocument(
    rawToken: string,
    file: { originalname: string; mimetype?: string; size: number; buffer: Buffer },
    body: { category?: string; title?: string; description?: string; task_id?: string },
    ip?: string,
  ) {
    const row = await this.resolvePortalRow(rawToken);
    const doc = await this.vaultService.uploadDocument(
      row.tenant_id,
      { email: row.employee_email, fullName: row.employee_name, role: 'OnboardingEmployee' },
      file,
      {
        owner_type: 'employee',
        employee_id: row.employee_id,
        category: body.category || 'Other supporting documents',
        folder_name: 'Onboarding',
        title: body.title || file?.originalname,
        description: body.description || 'Submitted via Employee Onboarding Portal',
      },
      ip,
    );

    await this.db.executeWithTenantContext(row.tenant_id, async (client) => {
      if (body.task_id) {
        await client.query(
          `UPDATE onboarding_tasks
           SET status = 'submitted', updated_at = NOW()
           WHERE onboarding_id = $1::uuid AND id = $2::uuid AND is_employee_task = true`,
          [row.id, body.task_id],
        );
      } else if (body.category) {
        await client.query(
          `UPDATE onboarding_tasks
           SET status = 'submitted', updated_at = NOW()
           WHERE onboarding_id = $1::uuid AND required_category = $2 AND status = 'pending'`,
          [row.id, body.category],
        );
      }

      await client.query(
        `UPDATE employee_onboardings
         SET status = CASE WHEN status IN ('Not Started', 'Awaiting Documents', 'In Progress') THEN 'Awaiting Verification' ELSE status END,
             updated_at = NOW()
         WHERE id = $1::uuid`,
        [row.id],
      );
    });

    return doc;
  }

  async portalCompleteTask(rawToken: string, taskId: string, ip?: string) {
    const row = await this.resolvePortalRow(rawToken);
    return this.db.executeWithTenantContext(row.tenant_id, async (client) => {
      const res = await client.query(
        `UPDATE onboarding_tasks
         SET status = 'completed', completed_at = NOW(), completed_by_name = $3, updated_at = NOW()
         WHERE onboarding_id = $1::uuid AND id = $2::uuid AND is_employee_task = true
         RETURNING *`,
        [row.id, taskId, row.employee_name],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Employee onboarding task not found.');
      }
      await client.query(
        `INSERT INTO audit_logs (actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1, 'OnboardingEmployee', 'ONBOARDING_PORTAL_TASK_COMPLETED', 'onboarding', $2, $3::uuid, $4::jsonb, $5)`,
        [row.employee_email, row.id, row.tenant_id, JSON.stringify({ task_id: taskId }), ip || null],
      );
      return res.rows[0];
    });
  }
}
