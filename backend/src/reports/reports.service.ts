import { BadRequestException, Injectable } from '@nestjs/common';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as XLSX from 'xlsx';
import { DatabaseService } from '../database/database.service';

export type ReportType =
  | 'agreements'
  | 'recipients'
  | 'team'
  | 'usage'
  | 'payments'
  | 'audit';

export type ReportGranularity = 'daily' | 'weekly' | 'monthly';

export interface ReportFilterInput {
  fromDate?: string;
  toDate?: string;
  status?: string;
  teamMemberId?: string;
  search?: string;
  granularity?: ReportGranularity;
  reportType?: ReportType;
}

export interface NormalizedReportFilters {
  fromDate: string | null;
  toDate: string | null;
  status: string | null;
  teamMemberId: string | null;
  search: string | null;
  granularity: ReportGranularity;
  reportType: ReportType;
}

@Injectable()
export class ReportsService {
  constructor(private readonly db: DatabaseService) {}

  normalizeFilters(raw: ReportFilterInput = {}): NormalizedReportFilters {
    const cleanFrom = raw.fromDate?.trim() || null;
    const cleanTo = raw.toDate?.trim() || null;

    if (cleanFrom && Number.isNaN(Date.parse(cleanFrom))) {
      throw new BadRequestException('Invalid fromDate format.');
    }
    if (cleanTo && Number.isNaN(Date.parse(cleanTo))) {
      throw new BadRequestException('Invalid toDate format.');
    }
    if (cleanFrom && cleanTo && new Date(cleanFrom) > new Date(cleanTo)) {
      throw new BadRequestException('fromDate cannot be later than toDate.');
    }

    const granularity: ReportGranularity =
      raw.granularity === 'daily' || raw.granularity === 'weekly' || raw.granularity === 'monthly'
        ? raw.granularity
        : 'monthly';

    const validTypes: ReportType[] = [
      'agreements',
      'recipients',
      'team',
      'usage',
      'payments',
      'audit',
    ];
    const reportType: ReportType =
      raw.reportType && validTypes.includes(raw.reportType) ? raw.reportType : 'agreements';

    return {
      fromDate: cleanFrom,
      toDate: cleanTo,
      status: raw.status && raw.status !== 'All' ? raw.status.trim() : null,
      teamMemberId: raw.teamMemberId?.trim() || null,
      search: raw.search?.trim() || null,
      granularity,
      reportType,
    };
  }

  private buildAgreementWhere(tenantId: string, filters: NormalizedReportFilters) {
    const conds = ['a.tenant_id = $1::uuid'];
    const params: any[] = [tenantId];

    if (filters.fromDate) {
      params.push(filters.fromDate);
      conds.push(`a.created_at >= $${params.length}::timestamptz`);
    }
    if (filters.toDate) {
      params.push(filters.toDate);
      conds.push(`a.created_at <= ($${params.length}::date + INTERVAL '1 day')`);
    }
    if (filters.status) {
      params.push(filters.status);
      conds.push(`a.status = $${params.length}`);
    }
    if (filters.teamMemberId) {
      params.push(filters.teamMemberId);
      conds.push(`a.created_by = $${params.length}::uuid`);
    }
    if (filters.search) {
      params.push(`%${filters.search}%`);
      const idx = params.length;
      conds.push(
        `(a.agreement_number ILIKE $${idx} OR a.recipient_name ILIKE $${idx} OR a.recipient_email ILIKE $${idx} OR a.template_type ILIKE $${idx})`,
      );
    }
    return { whereSql: conds.join(' AND '), params };
  }

  async getTenantDashboard(tenantId: string, rawFilters: ReportFilterInput = {}) {
    const filters = this.normalizeFilters(rawFilters);
    const { whereSql, params } = this.buildAgreementWhere(tenantId, filters);

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      const kpiRes = await client.query(
        `SELECT
           COUNT(*)::int AS total_created,
           COUNT(*) FILTER (WHERE a.status <> 'Draft')::int AS sent_count,
           COUNT(*) FILTER (WHERE a.status = 'Completed')::int AS completed_count,
           COUNT(*) FILTER (WHERE a.status = 'Rejected')::int AS rejected_count,
           COUNT(*) FILTER (WHERE a.status = 'Cancelled')::int AS cancelled_count,
           COUNT(*) FILTER (WHERE a.status = 'Expired')::int AS expired_count,
           COUNT(*) FILTER (WHERE a.status IN ('Awaiting OTP', 'Awaiting signature', 'Partially signed', 'Finalizing'))::int AS pending_count,
           COUNT(*) FILTER (WHERE a.expires_at IS NOT NULL AND a.expires_at < NOW() AND a.status NOT IN ('Completed', 'Rejected', 'Cancelled', 'Expired'))::int AS overdue_count,
           ROUND(COALESCE(AVG(EXTRACT(EPOCH FROM (a.completed_at - COALESCE(a.sent_at, a.created_at))) / 3600.0) FILTER (WHERE a.status = 'Completed' AND a.completed_at IS NOT NULL), 0)::numeric, 2) AS avg_completion_hours
         FROM agreements a
         WHERE ${whereSql}`,
        params,
      );

      const recKpiRes = await client.query(
        `SELECT
           COUNT(*) FILTER (WHERE sr.viewed_at IS NOT NULL)::int AS viewed_count,
           COUNT(*) FILTER (WHERE sr.status = 'SIGNED')::int AS signed_count,
           ROUND(COALESCE(AVG(EXTRACT(EPOCH FROM (sr.signed_at - COALESCE(sr.invite_sent_at, sr.created_at))) / 3600.0) FILTER (WHERE sr.status = 'SIGNED' AND sr.signed_at IS NOT NULL), 0)::numeric, 2) AS avg_recipient_turnaround_hours
         FROM signing_recipients sr
         JOIN agreements a ON a.id = sr.agreement_id
         WHERE ${whereSql}`,
        params,
      );

      const truncUnit =
        filters.granularity === 'daily'
          ? 'day'
          : filters.granularity === 'weekly'
            ? 'week'
            : 'month';

      const trendRes = await client.query(
        `SELECT
           to_char(date_trunc('${truncUnit}', a.created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS period,
           COUNT(*)::int AS created,
           COUNT(*) FILTER (WHERE a.status = 'Completed')::int AS completed,
           COUNT(*) FILTER (WHERE a.status = 'Rejected')::int AS rejected
         FROM agreements a
         WHERE ${whereSql}
         GROUP BY 1
         ORDER BY 1 ASC
         LIMIT 30`,
        params,
      );

      const subRes = await client.query(
        `SELECT sp.name AS plan_name, sp.max_agreements_per_month, ts.status,
                COALESCE(ur.agreements_created, 0)::int AS agreements_created
         FROM tenant_subscriptions ts
         JOIN subscription_plans sp ON sp.id = ts.plan_id
         LEFT JOIN usage_records ur
           ON ur.tenant_id = ts.tenant_id
          AND ur.period_start = date_trunc('month', NOW() AT TIME ZONE 'UTC')::date
         WHERE ts.tenant_id = $1::uuid
         ORDER BY ts.updated_at DESC NULLS LAST, ts.created_at DESC
         LIMIT 1`,
        [tenantId],
      );

      let credits = {
        credits_purchased: 0,
        credits_consumed: 0,
        credits_reversed: 0,
        credits_remaining: 0,
      };
      try {
        const crRes = await client.query(
          `SELECT credits_purchased, credits_consumed, credits_reversed, credits_remaining
           FROM document_credit_wallets WHERE tenant_id = $1::uuid`,
          [tenantId],
        );
        if (crRes.rows[0]) {
          credits = {
            credits_purchased: Number(crRes.rows[0].credits_purchased || 0),
            credits_consumed: Number(crRes.rows[0].credits_consumed || 0),
            credits_reversed: Number(crRes.rows[0].credits_reversed || 0),
            credits_remaining: Number(crRes.rows[0].credits_remaining || 0),
          };
        }
      } catch {
        // Ignore if table unavailable
      }

      const payRes = await client.query(
        `SELECT
           COUNT(*) FILTER (WHERE status IN ('PAYMENT_COMPLETED', 'COMPLETED'))::int AS completed_payments,
           COALESCE(SUM(amount) FILTER (WHERE status IN ('PAYMENT_COMPLETED', 'COMPLETED') AND provider <> 'SIMULATED'), 0)::numeric(12,2) AS total_paid_inr
         FROM payments
         WHERE tenant_id = $1::uuid`,
        [tenantId],
      );

      const teamRes = await client.query(
        `SELECT u.id, u.full_name, u.email,
                COUNT(a.id)::int AS agreements_created,
                COUNT(a.id) FILTER (WHERE a.status = 'Completed')::int AS agreements_completed
         FROM tenant_memberships tm
         JOIN users u ON u.id = tm.user_id
         LEFT JOIN agreements a ON a.created_by = u.id AND a.tenant_id = tm.tenant_id
         WHERE tm.tenant_id = $1::uuid
         GROUP BY u.id, u.full_name, u.email
         ORDER BY agreements_created DESC, u.full_name ASC
         LIMIT 15`,
        [tenantId],
      );

      const kpi = kpiRes.rows[0] || {};
      const recKpi = recKpiRes.rows[0] || {};
      const sentCount = Number(kpi.sent_count || 0);
      const completedCount = Number(kpi.completed_count || 0);
      const subRow = subRes.rows[0] || null;
      const maxDocs = subRow ? Number(subRow.max_agreements_per_month || 0) : 0;
      const usedDocs = subRow ? Number(subRow.agreements_created || 0) : 0;

      return {
        filters,
        summary: {
          total_created: Number(kpi.total_created || 0),
          sent_count: sentCount,
          viewed_count: Number(recKpi.viewed_count || 0),
          signed_count: Number(recKpi.signed_count || 0),
          completed_count: completedCount,
          rejected_count: Number(kpi.rejected_count || 0),
          cancelled_count: Number(kpi.cancelled_count || 0),
          expired_count: Number(kpi.expired_count || 0),
          pending_count: Number(kpi.pending_count || 0),
          overdue_count: Number(kpi.overdue_count || 0),
          completion_rate_pct: sentCount > 0 ? Math.round((completedCount / sentCount) * 100) : 0,
          avg_completion_hours: Number(kpi.avg_completion_hours || 0),
          avg_recipient_turnaround_hours: Number(recKpi.avg_recipient_turnaround_hours || 0),
        },
        trends: trendRes.rows,
        usage: {
          plan_name: subRow?.plan_name || 'None',
          subscription_status: subRow?.status || 'NONE',
          max_agreements_per_month: maxDocs,
          agreements_created: usedDocs,
          remaining_agreements: maxDocs === -1 ? null : Math.max(0, maxDocs - usedDocs),
        },
        credits,
        payments: {
          completed_payments: Number(payRes.rows[0]?.completed_payments || 0),
          total_paid_inr: Number(payRes.rows[0]?.total_paid_inr || 0),
        },
        team_activity: teamRes.rows,
      };
    });
  }

  async getAdvancedReport(tenantId: string, rawFilters: ReportFilterInput = {}) {
    const filters = this.normalizeFilters(rawFilters);
    const { whereSql, params } = this.buildAgreementWhere(tenantId, filters);

    return this.db.executeWithTenantContext(tenantId, async (client) => {
      switch (filters.reportType) {
        case 'agreements': {
          const res = await client.query(
            `SELECT a.agreement_number, a.template_type, a.department, a.recipient_name,
                    a.recipient_email, a.status, a.created_at, a.sent_at, a.completed_at, a.expires_at
             FROM agreements a
             WHERE ${whereSql}
             ORDER BY a.created_at DESC
             LIMIT 500`,
            params,
          );
          return {
            report_type: 'agreements',
            columns: ['Agreement #', 'Template', 'Department', 'Recipient', 'Email', 'Status', 'Created', 'Completed'],
            rows: res.rows.map((r) => ({
              'Agreement #': r.agreement_number,
              Template: r.template_type,
              Department: r.department,
              Recipient: r.recipient_name,
              Email: r.recipient_email,
              Status: r.status,
              Created: r.created_at ? new Date(r.created_at).toISOString().slice(0, 10) : '',
              Completed: r.completed_at ? new Date(r.completed_at).toISOString().slice(0, 10) : '—',
            })),
          };
        }

        case 'recipients': {
          const res = await client.query(
            `SELECT a.agreement_number, sr.name, sr.email, COALESCE(sr.recipient_role, 'SIGNER') AS role,
                    sr.signing_order, sr.status, sr.viewed_at, sr.signed_at, sr.decline_reason
             FROM signing_recipients sr
             JOIN agreements a ON a.id = sr.agreement_id
             WHERE ${whereSql}
             ORDER BY sr.created_at DESC
             LIMIT 500`,
            params,
          );
          return {
            report_type: 'recipients',
            columns: ['Agreement #', 'Recipient', 'Email', 'Role', 'Order', 'Status', 'Viewed', 'Signed', 'Decline Reason'],
            rows: res.rows.map((r) => ({
              'Agreement #': r.agreement_number,
              Recipient: r.name,
              Email: r.email,
              Role: r.role,
              Order: Number(r.signing_order || 1),
              Status: r.status,
              Viewed: r.viewed_at ? new Date(r.viewed_at).toISOString().slice(0, 16).replace('T', ' ') : '—',
              Signed: r.signed_at ? new Date(r.signed_at).toISOString().slice(0, 16).replace('T', ' ') : '—',
              'Decline Reason': r.decline_reason || '—',
            })),
          };
        }

        case 'team': {
          const res = await client.query(
            `SELECT u.full_name, u.email, r.name AS role_name, tm.department,
                    COUNT(a.id)::int AS agreements_created,
                    COUNT(a.id) FILTER (WHERE a.status = 'Completed')::int AS agreements_completed
             FROM tenant_memberships tm
             JOIN users u ON u.id = tm.user_id
             LEFT JOIN roles r ON r.id = tm.role_id
             LEFT JOIN agreements a ON a.created_by = u.id AND a.tenant_id = tm.tenant_id
             WHERE tm.tenant_id = $1::uuid
             GROUP BY u.full_name, u.email, r.name, tm.department
             ORDER BY agreements_created DESC`,
            [tenantId],
          );
          return {
            report_type: 'team',
            columns: ['Member', 'Email', 'Role', 'Department', 'Created', 'Completed', 'Completion %'],
            rows: res.rows.map((r) => {
              const created = Number(r.agreements_created || 0);
              const completed = Number(r.agreements_completed || 0);
              return {
                Member: r.full_name,
                Email: r.email,
                Role: r.role_name || 'Member',
                Department: r.department || 'General',
                Created: created,
                Completed: completed,
                'Completion %': created > 0 ? `${Math.round((completed / created) * 100)}%` : '0%',
              };
            }),
          };
        }

        case 'usage': {
          const res = await client.query(
            `SELECT ur.period_start, ur.period_end, ur.agreements_created, ur.agreements_completed
             FROM usage_records ur
             WHERE ur.tenant_id = $1::uuid
             ORDER BY ur.period_start DESC
             LIMIT 24`,
            [tenantId],
          );
          return {
            report_type: 'usage',
            columns: ['Period Start', 'Period End', 'Agreements Created', 'Agreements Completed'],
            rows: res.rows.map((r) => ({
              'Period Start': String(r.period_start).slice(0, 10),
              'Period End': String(r.period_end).slice(0, 10),
              'Agreements Created': Number(r.agreements_created || 0),
              'Agreements Completed': Number(r.agreements_completed || 0),
            })),
          };
        }

        case 'payments': {
          const res = await client.query(
            `SELECT checkout_reference, amount, currency, provider, status,
                    COALESCE(metadata->>'purchase_type', 'subscription') AS purchase_type,
                    verified_at, created_at
             FROM payments
             WHERE tenant_id = $1::uuid
             ORDER BY created_at DESC
             LIMIT 200`,
            [tenantId],
          );
          return {
            report_type: 'payments',
            columns: ['Reference', 'Type', 'Amount', 'Currency', 'Provider', 'Status', 'Date'],
            rows: res.rows.map((r) => ({
              Reference: r.checkout_reference || '—',
              Type: r.purchase_type,
              Amount: Number(r.amount || 0),
              Currency: r.currency || 'INR',
              Provider: r.provider,
              Status: r.status,
              Date: r.created_at ? new Date(r.created_at).toISOString().slice(0, 10) : '',
            })),
          };
        }

        case 'audit': {
          const res = await client.query(
            `SELECT actor_email, actor_role, action, target_type, ip_address, created_at
             FROM audit_logs
             WHERE tenant_id = $1::uuid
             ORDER BY created_at DESC
             LIMIT 300`,
            [tenantId],
          );
          return {
            report_type: 'audit',
            columns: ['Actor', 'Role', 'Action', 'Target', 'IP Address', 'Timestamp'],
            rows: res.rows.map((r) => ({
              Actor: r.actor_email || 'System',
              Role: r.actor_role || 'System',
              Action: r.action,
              Target: r.target_type || '—',
              'IP Address': r.ip_address || '—',
              Timestamp: r.created_at ? new Date(r.created_at).toISOString().slice(0, 19).replace('T', ' ') : '',
            })),
          };
        }
      }
    });
  }

  async exportReport(
    tenantId: string,
    format: 'csv' | 'xlsx' | 'pdf',
    rawFilters: ReportFilterInput = {},
  ): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
    const dashboard = await this.getTenantDashboard(tenantId, rawFilters);
    const report = await this.getAdvancedReport(tenantId, rawFilters);
    const dateTag = new Date().toISOString().slice(0, 10);
    const baseName = `gsign-${report.report_type}-report-${dateTag}`;

    if (format === 'csv') {
      const esc = (v: unknown) => {
        const s = String(v ?? '').replace(/\r?\n/g, ' ');
        return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [
        report.columns.map(esc).join(','),
        ...report.rows.map((row) => report.columns.map((c) => esc(row[c])).join(',')),
      ];
      return {
        buffer: Buffer.from(`\uFEFF${lines.join('\n')}`, 'utf8'),
        mimeType: 'text/csv; charset=utf-8',
        fileName: `${baseName}.csv`,
      };
    }

    if (format === 'xlsx') {
      const wb = XLSX.utils.book_new();
      const summaryRows = [
        { Metric: 'Report Type', Value: report.report_type.toUpperCase() },
        { Metric: 'Total Agreements Created', Value: dashboard.summary.total_created },
        { Metric: 'Completed Agreements', Value: dashboard.summary.completed_count },
        { Metric: 'Completion Rate (%)', Value: `${dashboard.summary.completion_rate_pct}%` },
        { Metric: 'Avg Completion Time (hrs)', Value: dashboard.summary.avg_completion_hours },
        { Metric: 'Pending / Overdue', Value: `${dashboard.summary.pending_count} / ${dashboard.summary.overdue_count}` },
        { Metric: 'Credits Remaining', Value: dashboard.credits.credits_remaining },
      ];
      const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
      const wsData = XLSX.utils.json_to_sheet(
        report.rows.length > 0 ? report.rows : [{ Notice: 'No records match the selected filters.' }],
      );
      XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');
      XLSX.utils.book_append_sheet(wb, wsData, 'Report Data');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      return {
        buffer: Buffer.from(buf),
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        fileName: `${baseName}.xlsx`,
      };
    }

    // PDF export via pdf-lib
    const pdfDoc = await PDFDocument.create();
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

    let page = pdfDoc.addPage([595.28, 841.89]);
    let y = 795;

    page.drawText(`GSIGN Enterprise Report: ${report.report_type.toUpperCase()}`, {
      x: 42,
      y,
      size: 15,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });
    y -= 18;
    page.drawText(
      `Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC | Rows: ${report.rows.length}`,
      { x: 42, y, size: 9, font: fontReg, color: rgb(0.39, 0.45, 0.55) },
    );
    y -= 20;
    page.drawText(
      `Summary: Created ${dashboard.summary.total_created} | Completed ${dashboard.summary.completed_count} (${dashboard.summary.completion_rate_pct}%) | Pending ${dashboard.summary.pending_count} | Credits Remaining ${dashboard.credits.credits_remaining}`,
      { x: 42, y, size: 9, font: fontBold, color: rgb(0.01, 0.52, 0.78) },
    );
    y -= 24;

    const headerLine = report.columns.join(' | ').slice(0, 95);
    page.drawText(headerLine, { x: 42, y, size: 8.5, font: fontBold, color: rgb(0.15, 0.2, 0.3) });
    y -= 14;

    if (report.rows.length === 0) {
      page.drawText('No records match the selected filters.', {
        x: 42,
        y,
        size: 9,
        font: fontReg,
        color: rgb(0.4, 0.45, 0.5),
      });
    } else {
      for (const row of report.rows.slice(0, 200)) {
        if (y < 52) {
          page = pdfDoc.addPage([595.28, 841.89]);
          y = 795;
        }
        const line = report.columns
          .map((c) => String(row[c] ?? ''))
          .join(' | ')
          .replace(/[^\x20-\x7E]/g, '?')
          .slice(0, 105);
        page.drawText(line, { x: 42, y, size: 8, font: fontReg, color: rgb(0.1, 0.12, 0.18) });
        y -= 13;
      }
    }

    const pdfBytes = await pdfDoc.save();
    return {
      buffer: Buffer.from(pdfBytes),
      mimeType: 'application/pdf',
      fileName: `${baseName}.pdf`,
    };
  }

  async getPlatformOwnerReport(rawFilters: ReportFilterInput = {}) {
    const filters = this.normalizeFilters(rawFilters);
    return this.db.executeAsSuperAdmin(async (client) => {
      const tenantStats = await client.query(`
        SELECT
          COUNT(*)::int AS total_tenants,
          COUNT(*) FILTER (WHERE status = 'Active' AND deleted_at IS NULL)::int AS active_tenants
        FROM tenants
      `);
      const userStats = await client.query(`
        SELECT COUNT(*)::int AS total_users, COUNT(*) FILTER (WHERE is_active = true)::int AS active_users
        FROM users
      `);
      const subStats = await client.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'ACTIVE')::int AS active_subscriptions,
          COUNT(*) FILTER (WHERE status = 'EXPIRED')::int AS expired_subscriptions
        FROM tenant_subscriptions
      `);
      const agrStats = await client.query(`
        SELECT
          COUNT(*)::int AS total_agreements,
          COUNT(*) FILTER (WHERE status = 'Completed')::int AS completed_agreements
        FROM agreements
      `);
      const payStats = await client.query(`
        SELECT
          COALESCE(SUM(amount) FILTER (WHERE status IN ('PAYMENT_COMPLETED', 'COMPLETED') AND provider <> 'SIMULATED'), 0)::numeric(12,2) AS live_revenue_inr,
          COUNT(*) FILTER (WHERE status IN ('PAYMENT_COMPLETED', 'COMPLETED') AND provider <> 'SIMULATED')::int AS live_payment_count
        FROM payments
      `);
      const creditStats = await client.query(`
        SELECT
          COALESCE(SUM(credits_purchased), 0)::int AS credits_purchased,
          COALESCE(SUM(credits_consumed), 0)::int AS credits_consumed,
          COALESCE(SUM(credits_remaining), 0)::int AS credits_remaining
        FROM document_credit_wallets
      `);
      const tenantSummaries = await client.query(`
        SELECT t.id, t.name, t.status,
               COUNT(DISTINCT a.id)::int AS agreements_created,
               COUNT(DISTINCT a.id) FILTER (WHERE a.status = 'Completed')::int AS agreements_completed,
               COALESCE(dcw.credits_remaining, 0)::int AS credits_remaining
        FROM tenants t
        LEFT JOIN agreements a ON a.tenant_id = t.id
        LEFT JOIN document_credit_wallets dcw ON dcw.tenant_id = t.id
        WHERE t.deleted_at IS NULL
        GROUP BY t.id, t.name, t.status, dcw.credits_remaining
        ORDER BY agreements_created DESC
        LIMIT 25
      `);

      return {
        filters,
        tenants: tenantStats.rows[0],
        users: userStats.rows[0],
        subscriptions: subStats.rows[0],
        agreements: agrStats.rows[0],
        revenue: {
          live_revenue_inr: Number(payStats.rows[0]?.live_revenue_inr || 0),
          live_payment_count: Number(payStats.rows[0]?.live_payment_count || 0),
        },
        credits: creditStats.rows[0],
        tenant_summaries: tenantSummaries.rows,
      };
    });
  }
}
