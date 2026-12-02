import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DatabaseService } from '../database/database.service';

export interface CreateEmployeeDto {
  full_name: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string;
  employment_type?: string;
  employment_status?: string;
  joining_date?: string;
  probation_start_date?: string;
  probation_end_date?: string;
  probation_status?: string;
  reporting_manager?: string;
  work_location?: string;
  salary_compensation?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  emergency_contact_relation?: string;
  offer_agreement_id?: string;
}

@Injectable()
export class EmployeesService {
  constructor(private readonly db: DatabaseService) {}

  private canViewCompensation(user: any, permissions: string[] = []): boolean {
    return Boolean(
      user?.isPlatformOwner ||
        user?.isSuperAdmin ||
        permissions.includes('team:manage'),
    );
  }

  private sanitizeEmployeeRow(row: any, canViewSalary: boolean) {
    if (!row) return row;
    return {
      ...row,
      salary_compensation: canViewSalary ? row.salary_compensation : '[RESTRICTED]',
      salary_restricted: !canViewSalary,
    };
  }

  private parseProbationEndDate(joiningDate?: string, probationPeriod?: string): string | null {
    if (!joiningDate || !probationPeriod) return null;
    const base = new Date(joiningDate);
    if (Number.isNaN(base.getTime())) return null;
    const match = String(probationPeriod).match(/(\d+)\s*(month|day|year)/i);
    if (!match) return null;
    const count = Number(match[1]);
    const unit = match[2].toLowerCase();
    if (unit.startsWith('month')) base.setMonth(base.getMonth() + count);
    else if (unit.startsWith('year')) base.setFullYear(base.getFullYear() + count);
    else base.setDate(base.getDate() + count);
    return base.toISOString().slice(0, 10);
  }

  async getTenantSettings(tenantId: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT auto_create_employee_on_offer_sign FROM tenants WHERE id = $1::uuid`,
        [tenantId],
      );
      return {
        auto_create_employee_on_offer_sign: Boolean(
          res.rows[0]?.auto_create_employee_on_offer_sign,
        ),
      };
    });
  }

  async updateTenantSettings(tenantId: string, autoCreate: boolean) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE tenants
         SET auto_create_employee_on_offer_sign = $2, updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING auto_create_employee_on_offer_sign`,
        [tenantId, Boolean(autoCreate)],
      );
      return {
        auto_create_employee_on_offer_sign: Boolean(
          res.rows[0]?.auto_create_employee_on_offer_sign,
        ),
      };
    });
  }

  async listEmployees(
    tenantId: string,
    user: any,
    permissions: string[] = [],
    filters: {
      search?: string;
      status?: string;
      department?: string;
      sort?: string;
      includeArchived?: boolean;
    } = {},
  ) {
    const canViewSalary = this.canViewCompensation(user, permissions);
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const params: any[] = [tenantId];
      const where: string[] = ['e.tenant_id = $1::uuid'];

      if (!filters.includeArchived) {
        where.push(`e.employment_status <> 'Archived'`);
      }
      if (filters.status) {
        params.push(filters.status);
        where.push(`e.employment_status = $${params.length}`);
      }
      if (filters.department) {
        params.push(filters.department);
        where.push(`e.department = $${params.length}`);
      }
      if (filters.search?.trim()) {
        params.push(`%${filters.search.trim().toLowerCase()}%`);
        const idx = params.length;
        where.push(
          `(LOWER(e.full_name) LIKE $${idx} OR LOWER(e.email) LIKE $${idx} OR LOWER(e.employee_code) LIKE $${idx} OR LOWER(e.designation) LIKE $${idx})`,
        );
      }

      const orderBy =
        filters.sort === 'name'
          ? 'e.full_name ASC'
          : filters.sort === 'joining_date'
            ? 'e.joining_date ASC NULLS LAST'
            : 'e.created_at DESC';

      const res = await client.query(
        `SELECT e.*,
                a.agreement_number AS offer_agreement_number,
                o.id AS onboarding_id,
                o.status AS onboarding_status
         FROM employee_records e
         LEFT JOIN agreements a ON a.id = e.offer_agreement_id
         LEFT JOIN employee_onboardings o ON o.employee_id = e.id
         WHERE ${where.join(' AND ')}
         ORDER BY ${orderBy}`,
        params,
      );

      return res.rows.map((r) => this.sanitizeEmployeeRow(r, canViewSalary));
    });
  }

  async getEmployee(tenantId: string, id: string, user: any, permissions: string[] = []) {
    const canViewSalary = this.canViewCompensation(user, permissions);
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `SELECT e.*,
                a.agreement_number AS offer_agreement_number,
                a.template_type AS offer_template_type,
                a.status AS offer_status,
                a.document_hash AS offer_document_hash,
                a.offer_details AS offer_details,
                o.id AS onboarding_id,
                o.status AS onboarding_status,
                o.joining_date AS onboarding_joining_date
         FROM employee_records e
         LEFT JOIN agreements a ON a.id = e.offer_agreement_id
         LEFT JOIN employee_onboardings o ON o.employee_id = e.id
         WHERE e.tenant_id = $1::uuid AND e.id = $2::uuid
         LIMIT 1`,
        [tenantId, id],
      );
      const emp = res.rows[0];
      if (!emp) {
        throw new NotFoundException('Employee record not found.');
      }

      const [docsRes, tasksRes, auditRes] = await Promise.all([
        client.query(
          `SELECT id, category, folder_name, title, file_name, verification_status, expiry_date, created_at
           FROM vault_documents
           WHERE tenant_id = $1::uuid AND employee_id = $2::uuid AND deleted_at IS NULL
           ORDER BY created_at DESC`,
          [tenantId, id],
        ),
        client.query(
          `SELECT id, title, category, priority, status, due_date, assigned_to_name, created_at
           FROM operational_tasks
           WHERE tenant_id = $1::uuid AND employee_id = $2::uuid
           ORDER BY created_at DESC`,
          [tenantId, id],
        ),
        client.query(
          `SELECT id, action, actor_email, metadata, created_at
           FROM audit_logs
           WHERE tenant_id = $1::uuid AND target_type = 'employee' AND target_id = $2
           ORDER BY created_at DESC
           LIMIT 30`,
          [tenantId, id],
        ),
      ]);

      return {
        ...this.sanitizeEmployeeRow(emp, canViewSalary),
        documents: docsRes.rows,
        operational_tasks: tasksRes.rows,
        activity_history: auditRes.rows,
      };
    });
  }

  async createEmployee(tenantId: string, user: any, dto: CreateEmployeeDto, ip?: string) {
    if (!dto.full_name?.trim() || !dto.email?.trim()) {
      throw new BadRequestException('Employee full name and email are required.');
    }

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      if (dto.offer_agreement_id) {
        const dup = await client.query(
          `SELECT id, employee_code FROM employee_records
           WHERE tenant_id = $1::uuid AND offer_agreement_id = $2::uuid LIMIT 1`,
          [tenantId, dto.offer_agreement_id],
        );
        if (dup.rows.length > 0) {
          throw new ConflictException(
            `Employee record ${dup.rows[0].employee_code} already exists for this Offer Letter.`,
          );
        }
      }

      const code = `EMP-${new Date().getUTCFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const history = [
        {
          event: 'Employee Record Created',
          status: dto.employment_status || 'Offer Accepted',
          actor: user?.email || 'system',
          timestamp: new Date().toISOString(),
        },
      ];

      const res = await client.query(
        `INSERT INTO employee_records (
           tenant_id, employee_code, offer_agreement_id, full_name, email, phone,
           department, designation, employment_type, employment_status,
           joining_date, probation_start_date, probation_end_date, probation_status,
           reporting_manager, work_location, salary_compensation,
           emergency_contact_name, emergency_contact_phone, emergency_contact_relation,
           employment_history, created_by
         ) VALUES (
           $1::uuid, $2, $3::uuid, $4, $5, $6,
           $7, $8, $9, $10,
           $11::date, $12::date, $13::date, $14,
           $15, $16, $17,
           $18, $19, $20,
           $21::jsonb, $22::uuid
         )
         RETURNING *`,
        [
          tenantId,
          code,
          dto.offer_agreement_id || null,
          dto.full_name.trim(),
          dto.email.trim().toLowerCase(),
          dto.phone?.trim() || null,
          dto.department?.trim() || 'HR',
          dto.designation?.trim() || '',
          dto.employment_type?.trim() || 'Full-time',
          dto.employment_status || 'Offer Accepted',
          dto.joining_date || null,
          dto.probation_start_date || dto.joining_date || null,
          dto.probation_end_date || null,
          dto.probation_status || (dto.probation_end_date ? 'In Progress' : 'Not Started'),
          dto.reporting_manager?.trim() || null,
          dto.work_location?.trim() || null,
          dto.salary_compensation?.trim() || null,
          dto.emergency_contact_name?.trim() || null,
          dto.emergency_contact_phone?.trim() || null,
          dto.emergency_contact_relation?.trim() || null,
          JSON.stringify(history),
          user?.id || null,
        ],
      );
      const emp = res.rows[0];

      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'EMPLOYEE_CREATED', 'employee', $4, $5::uuid, $6::jsonb, $7)`,
        [
          user?.id || null,
          user?.email || 'system@gsign.in',
          user?.role || 'System',
          emp.id,
          tenantId,
          JSON.stringify({ employee_code: code, offer_agreement_id: dto.offer_agreement_id || null }),
          ip || null,
        ],
      );

      return emp;
    });
  }

  async createFromOfferLetter(tenantId: string, user: any, agreementId: string, ip?: string) {
    const agreement = await this.db.executeWithTenantContext(tenantId, async (client) => {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(agreementId);
      const res = await client.query(
        isUuid
          ? `SELECT * FROM agreements WHERE tenant_id = $1::uuid AND id = $2::uuid LIMIT 1`
          : `SELECT * FROM agreements WHERE tenant_id = $1::uuid AND agreement_number = $2 LIMIT 1`,
        [tenantId, agreementId],
      );
      return res.rows[0] || null;
    });

    if (!agreement) {
      throw new NotFoundException('Offer Letter agreement not found.');
    }
    if (agreement.status !== 'Completed') {
      throw new BadRequestException(
        'An Employee Record can only be created after the Offer Letter is fully signed (Completed).',
      );
    }

    const offer = agreement.offer_details || {};
    const joiningDate = offer.joining_date || null;
    const probationEnd = this.parseProbationEndDate(joiningDate, offer.probation_period);

    return this.createEmployee(
      tenantId,
      user,
      {
        offer_agreement_id: agreement.id,
        full_name: offer.candidate_name || agreement.recipient_name,
        email: agreement.recipient_email,
        phone: agreement.recipient_phone || undefined,
        department: agreement.department || 'HR',
        designation: offer.designation || 'Employee',
        employment_type: offer.employment_type || 'Full-time',
        employment_status: 'Offer Accepted',
        joining_date: joiningDate || undefined,
        probation_start_date: joiningDate || undefined,
        probation_end_date: probationEnd || undefined,
        probation_status: probationEnd ? 'In Progress' : 'Not Started',
        reporting_manager: offer.reporting_manager || undefined,
        work_location: offer.work_location || undefined,
        salary_compensation:
          offer.salary_compensation ||
          (agreement.fee_amount ? `INR ${Number(agreement.fee_amount).toLocaleString('en-IN')}` : undefined),
      },
      ip,
    );
  }

  async updateEmployee(
    tenantId: string,
    user: any,
    id: string,
    dto: Partial<CreateEmployeeDto>,
    ip?: string,
  ) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM employee_records WHERE tenant_id = $1::uuid AND id = $2::uuid FOR UPDATE`,
        [tenantId, id],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new NotFoundException('Employee record not found.');
      }

      const history: any[] = Array.isArray(existing.employment_history)
        ? [...existing.employment_history]
        : [];
      if (dto.employment_status && dto.employment_status !== existing.employment_status) {
        history.push({
          event: `Status changed to ${dto.employment_status}`,
          from: existing.employment_status,
          to: dto.employment_status,
          actor: user?.email || 'system',
          timestamp: new Date().toISOString(),
        });
      }
      if (dto.probation_status && dto.probation_status !== existing.probation_status) {
        history.push({
          event: `Probation status: ${dto.probation_status}`,
          actor: user?.email || 'system',
          timestamp: new Date().toISOString(),
        });
      }

      const res = await client.query(
        `UPDATE employee_records
         SET full_name = COALESCE($3, full_name),
             email = COALESCE($4, email),
             phone = COALESCE($5, phone),
             department = COALESCE($6, department),
             designation = COALESCE($7, designation),
             employment_type = COALESCE($8, employment_type),
             employment_status = COALESCE($9, employment_status),
             joining_date = COALESCE($10::date, joining_date),
             probation_start_date = COALESCE($11::date, probation_start_date),
             probation_end_date = COALESCE($12::date, probation_end_date),
             probation_status = COALESCE($13, probation_status),
             reporting_manager = COALESCE($14, reporting_manager),
             work_location = COALESCE($15, work_location),
             salary_compensation = COALESCE($16, salary_compensation),
             emergency_contact_name = COALESCE($17, emergency_contact_name),
             emergency_contact_phone = COALESCE($18, emergency_contact_phone),
             emergency_contact_relation = COALESCE($19, emergency_contact_relation),
             employment_history = $20::jsonb,
             updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [
          tenantId,
          id,
          dto.full_name?.trim() || null,
          dto.email?.trim().toLowerCase() || null,
          dto.phone !== undefined ? dto.phone?.trim() || null : null,
          dto.department?.trim() || null,
          dto.designation !== undefined ? dto.designation?.trim() || '' : null,
          dto.employment_type?.trim() || null,
          dto.employment_status || null,
          dto.joining_date || null,
          dto.probation_start_date || null,
          dto.probation_end_date || null,
          dto.probation_status || null,
          dto.reporting_manager !== undefined ? dto.reporting_manager?.trim() || null : null,
          dto.work_location !== undefined ? dto.work_location?.trim() || null : null,
          dto.salary_compensation !== undefined ? dto.salary_compensation?.trim() || null : null,
          dto.emergency_contact_name !== undefined ? dto.emergency_contact_name?.trim() || null : null,
          dto.emergency_contact_phone !== undefined ? dto.emergency_contact_phone?.trim() || null : null,
          dto.emergency_contact_relation !== undefined ? dto.emergency_contact_relation?.trim() || null : null,
          JSON.stringify(history),
        ],
      );

      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'EMPLOYEE_UPDATED', 'employee', $4, $5::uuid, $6::jsonb, $7)`,
        [
          user?.id || null,
          user?.email || 'system@gsign.in',
          user?.role || 'System',
          id,
          tenantId,
          JSON.stringify({ updated_fields: Object.keys(dto) }),
          ip || null,
        ],
      );

      return res.rows[0];
    });
  }

  async archiveEmployee(tenantId: string, user: any, id: string, ip?: string) {
    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const res = await client.query(
        `UPDATE employee_records
         SET employment_status = 'Archived', archived_at = NOW(), updated_at = NOW()
         WHERE tenant_id = $1::uuid AND id = $2::uuid
         RETURNING *`,
        [tenantId, id],
      );
      if (!res.rows[0]) {
        throw new NotFoundException('Employee record not found.');
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, actor_email, actor_role, action, target_type, target_id, tenant_id, metadata, ip_address)
         VALUES ($1::uuid, $2, $3, 'EMPLOYEE_ARCHIVED', 'employee', $4, $5::uuid, '{}'::jsonb, $6)`,
        [user?.id || null, user?.email || 'system@gsign.in', user?.role || 'System', id, tenantId, ip || null],
      );
      return res.rows[0];
    });
  }
}
