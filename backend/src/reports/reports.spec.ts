import * as assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import * as zlib from 'zlib';
import { ReportsService } from './reports.service';
import { ReportsController } from './reports.controller';

async function runTests() {
  // 1. Date validation
  const mockDbEmpty = {
    executeWithTenantContext: async (_tid: string, fn: any) =>
      fn({ query: async () => ({ rows: [] }) }),
    executeAsSuperAdmin: async (fn: any) =>
      fn({ query: async () => ({ rows: [] }) }),
  } as any;

  const emptySvc = new ReportsService(mockDbEmpty);
  assert.throws(
    () => emptySvc.normalizeFilters({ fromDate: 'not-a-date' }),
    BadRequestException,
  );
  assert.throws(
    () => emptySvc.normalizeFilters({ fromDate: '2026-12-10', toDate: '2026-12-01' }),
    BadRequestException,
  );

  // Empty dataset handled gracefully
  const emptyDash = await emptySvc.getTenantDashboard('tenant-1');
  assert.equal(emptyDash.summary.total_created, 0);
  assert.equal(emptyDash.summary.completion_rate_pct, 0);
  assert.equal(emptyDash.credits.credits_remaining, 0);

  // Tenant isolation guard on controller
  const ctrl = new ReportsController(emptySvc);
  await assert.rejects(() => ctrl.getDashboard(null), BadRequestException);

  // 2. Real aggregate mapping + CSV, XLSX, and PDF exports
  const mockDbData = {
    executeWithTenantContext: async (_tid: string, fn: any) =>
      fn({
        query: async (sql: string) => {
          if (sql.includes('AS total_created')) {
            return {
              rows: [
                {
                  total_created: 12,
                  sent_count: 10,
                  completed_count: 7,
                  rejected_count: 1,
                  cancelled_count: 0,
                  expired_count: 1,
                  pending_count: 1,
                  overdue_count: 1,
                  avg_completion_hours: 4.5,
                },
              ],
            };
          }
          if (sql.includes('AS viewed_count')) {
            return {
              rows: [{ viewed_count: 9, signed_count: 8, avg_recipient_turnaround_hours: 2.25 }],
            };
          }
          if (sql.includes('date_trunc(')) {
            return { rows: [{ period: '2026-12-01', created: 12, completed: 7, rejected: 1 }] };
          }
          if (sql.includes('FROM tenant_subscriptions')) {
            return {
              rows: [{ plan_name: 'Starter', max_agreements_per_month: 25, status: 'ACTIVE', agreements_created: 12 }],
            };
          }
          if (sql.includes('FROM document_credit_wallets')) {
            return {
              rows: [{ credits_purchased: 5, credits_consumed: 1, credits_reversed: 0, credits_remaining: 4 }],
            };
          }
          if (sql.includes('FROM payments')) {
            return { rows: [{ completed_payments: 2, total_paid_inr: 1200 }] };
          }
          if (sql.includes('FROM agreements a')) {
            return {
              rows: [
                {
                  agreement_number: 'AGR-2026-0001',
                  template_type: 'NDA',
                  department: 'Legal',
                  recipient_name: 'Riya Patel',
                  recipient_email: 'riya@example.com',
                  status: 'Completed',
                  created_at: '2026-12-01T08:00:00Z',
                  completed_at: '2026-12-01T12:30:00Z',
                },
              ],
            };
          }
          return { rows: [] };
        },
      }),
    executeAsSuperAdmin: async (fn: any) => fn({ query: async () => ({ rows: [] }) }),
  } as any;

  const svc = new ReportsService(mockDbData);
  const dash = await svc.getTenantDashboard('tenant-1', { granularity: 'monthly' });
  assert.equal(dash.summary.total_created, 12);
  assert.equal(dash.summary.completion_rate_pct, 70);
  assert.equal(dash.credits.credits_remaining, 4);

  // CSV Export
  const csvOut = await svc.exportReport('tenant-1', 'csv', { reportType: 'agreements' });
  assert.equal(csvOut.mimeType, 'text/csv; charset=utf-8');
  const csvText = csvOut.buffer.toString('utf8');
  assert.ok(csvText.startsWith('\uFEFF'));
  assert.ok(csvText.includes('AGR-2026-0001'));
  assert.ok(csvText.includes('Riya Patel'));

  // Genuine XLSX Export (verify ZIP magic bytes & parse workbook back with XLSX)
  const xlsxOut = await svc.exportReport('tenant-1', 'xlsx', { reportType: 'agreements' });
  assert.equal(
    xlsxOut.mimeType,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  assert.equal(xlsxOut.buffer[0], 0x50); // P
  assert.equal(xlsxOut.buffer[1], 0x4b); // K
  // Verify genuine PKZIP entries (workbook.xml & sheet2.xml) using Node's zlib
  const entries: Record<string, string> = {};
  let pos = 0;
  while (pos + 30 <= xlsxOut.buffer.length && xlsxOut.buffer.readUInt32LE(pos) === 0x04034b50) {
    const compSize = xlsxOut.buffer.readUInt32LE(pos + 18);
    const nameLen = xlsxOut.buffer.readUInt16LE(pos + 26);
    const extraLen = xlsxOut.buffer.readUInt16LE(pos + 28);
    const name = xlsxOut.buffer.subarray(pos + 30, pos + 30 + nameLen).toString('utf8');
    const dataStart = pos + 30 + nameLen + extraLen;
    const compressed = xlsxOut.buffer.subarray(dataStart, dataStart + compSize);
    entries[name] = zlib.inflateRawSync(compressed).toString('utf8');
    pos = dataStart + compSize;
  }
  assert.ok(entries['xl/workbook.xml']?.includes('Summary'));
  assert.ok(entries['xl/workbook.xml']?.includes('Report Data'));
  assert.ok(entries['xl/worksheets/sheet2.xml']?.includes('AGR-2026-0001'));

  // Genuine PDF Export (verify %PDF- magic header & non-empty buffer)
  const pdfOut = await svc.exportReport('tenant-1', 'pdf', { reportType: 'agreements' });
  assert.equal(pdfOut.mimeType, 'application/pdf');
  assert.equal(pdfOut.buffer.subarray(0, 5).toString('ascii'), '%PDF-');
  assert.ok(pdfOut.buffer.length > 500);

  if (typeof describe !== 'function') {
    console.log('ALL REPORTS & ANALYTICS TESTS PASSED');
  }
}

if (typeof describe === 'function') {
  describe('ReportsService', () => {
    it('passes all reports and analytics tests', async () => {
      await runTests();
    });
  });
} else {
  runTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
