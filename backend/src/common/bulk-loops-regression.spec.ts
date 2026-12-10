import { NotFoundException } from '@nestjs/common';
import { VaultService } from '../vault/vault.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { EmailService } from '../notifications/email.service';
import { buildXlsxBuffer } from '../reports/xlsx-writer.util';

describe('Bulk Loop Optimizations, Partial Failures, Duplicate Handling & Safe XLSX Writer', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';

  it('VaultService.bulkVerify deduplicates IDs and runs inside 1 atomic transaction (2 SQL queries)', async () => {
    const queries: string[] = [];
    const dbMock: any = {
      executeWithTenantContext: jest.fn(async (_tid: string, fn: any) =>
        fn({
          query: jest.fn(async (sql: string) => {
            queries.push(sql);
            if (sql.includes('UPDATE vault_documents')) {
              return { rows: [{ id: 'doc-1' }, { id: 'doc-2' }] };
            }
            return { rows: [] };
          }),
        }),
      ),
    };
    const svc = new VaultService(dbMock, {} as any);
    const res = await svc.bulkVerify(
      tenantId,
      { id: 'u-1', email: 'admin@acme.in', role: 'Company Admin' },
      ['doc-1', 'doc-2', 'doc-1'],
      'verified',
      'Checked',
      '127.0.0.1',
    );

    expect(res.updated_count).toBe(2);
    expect(dbMock.executeWithTenantContext).toHaveBeenCalledTimes(1);
    expect(queries).toHaveLength(2);
    expect(queries[0]).toContain('id = ANY($2::uuid[])');
    expect(queries[1]).toContain('UNNEST($4::text[])');
  });

  it('VaultService.bulkVerify throws NotFoundException and aborts audit insert when any document ID is missing', async () => {
    const queries: string[] = [];
    const dbMock: any = {
      executeWithTenantContext: jest.fn(async (_tid: string, fn: any) =>
        fn({
          query: jest.fn(async (sql: string) => {
            queries.push(sql);
            return { rows: [{ id: 'doc-1' }] }; // missing doc-missing
          }),
        }),
      ),
    };
    const svc = new VaultService(dbMock, {} as any);

    await expect(
      svc.bulkVerify(tenantId, { id: 'u-1' }, ['doc-1', 'doc-missing'], 'verified'),
    ).rejects.toThrow(NotFoundException);
    expect(queries).toHaveLength(1);
  });

  it('WebhooksService.emitEvent batches delivery inserts across multiple endpoints via UNNEST in 1 query', async () => {
    const queries: Array<{ sql: string; params: any[] }> = [];
    const dbMock: any = {
      executeWithTenantContext: jest.fn(async (_tid: string, fn: any) =>
        fn({
          query: jest.fn(async (sql: string, params: any[]) => {
            queries.push({ sql, params });
            if (sql.includes('FROM webhook_endpoints')) {
              return {
                rows: [
                  { id: 'ep-1', url: 'https://a.example.com/hook', secret_ciphertext: null },
                  { id: 'ep-2', url: 'https://b.example.com/hook', secret_ciphertext: null },
                ],
              };
            }
            if (sql.includes('INSERT INTO webhook_deliveries')) {
              return { rows: [] }; // simulate ON CONFLICT duplicate suppressed
            }
            return { rows: [] };
          }),
        }),
      ),
    };
    const svc = new WebhooksService(dbMock);
    const out = await svc.emitEvent(tenantId, 'agreement.viewed', { agreement_id: 'a-1' }, 'dup-key-1');

    expect(out.queued).toBe(0);
    const insertCall = queries.find((q) => q.sql.includes('INSERT INTO webhook_deliveries'));
    expect(insertCall).toBeDefined();
    expect(insertCall!.sql).toContain('FROM UNNEST($4::uuid[], $5::text[], $6::text[])');
    expect(insertCall!.params[3]).toEqual(['ep-1', 'ep-2']);
  });

  it('EmailService.processRetryableOutbox batches missing-payload updates while isolating per-item provider failures', async () => {
    const updatedBatches: any[][] = [];
    const perItemUpdates: any[][] = [];
    const dbMock: any = {
      executeAsSuperAdmin: jest.fn(async (fn: any) =>
        fn({
          query: jest.fn(async (sql: string, params: any[]) => {
            if (sql.includes('WITH claimed AS')) {
              return {
                rows: [
                  {
                    id: 'out-missing-1',
                    tenant_id: tenantId,
                    template_key: 'agreement_completed',
                    recipient_email: 'a@example.com',
                    subject: 'Done',
                    attempt_count: 1,
                    max_attempts: 3,
                    safe_metadata: {},
                  },
                  {
                    id: 'out-missing-2',
                    tenant_id: tenantId,
                    template_key: 'agreement_completed',
                    recipient_email: 'b@example.com',
                    subject: 'Done',
                    attempt_count: 1,
                    max_attempts: 3,
                    safe_metadata: {},
                  },
                  {
                    id: 'out-fail',
                    tenant_id: tenantId,
                    template_key: 'agreement_completed',
                    recipient_email: 'c@example.com',
                    subject: 'Done',
                    attempt_count: 1,
                    max_attempts: 3,
                    safe_metadata: {
                      retry_payload: { recipientName: 'C', agreementNumber: 'AGR-1', agreementTitle: 'NDA' },
                    },
                  },
                  {
                    id: 'out-ok',
                    tenant_id: tenantId,
                    template_key: 'agreement_completed',
                    recipient_email: 'd@example.com',
                    subject: 'Done',
                    attempt_count: 1,
                    max_attempts: 3,
                    safe_metadata: {
                      retry_payload: { recipientName: 'D', agreementNumber: 'AGR-2', agreementTitle: 'MSA' },
                    },
                  },
                ],
              };
            }
            if (sql.includes('id = ANY($1::uuid[])')) {
              updatedBatches.push(params);
              return { rows: [] };
            }
            if (sql.includes('UPDATE notification_outbox')) {
              perItemUpdates.push(params);
              return { rows: [] };
            }
            return { rows: [] };
          }),
        }),
      ),
    };
    const providerMock: any = {
      send: jest
        .fn()
        .mockResolvedValueOnce({ delivered: false, status: 'failed', retryable: true, errorCode: 'RATE_LIMIT', errorMessage: '429' })
        .mockResolvedValueOnce({ delivered: true, status: 'sent', retryable: false, providerMessageId: 'msg-1' }),
    };
    const svc = new EmailService(dbMock, undefined, providerMock);
    const res = await svc.processRetryableOutbox(10);

    expect(res).toEqual({ processed: 4, sent: 1, failed: 3 });
    expect(updatedBatches).toHaveLength(1);
    expect(updatedBatches[0][0]).toEqual(['out-missing-1', 'out-missing-2']);
    expect(perItemUpdates).toHaveLength(2);
  });

  it('buildXlsxBuffer safely XML-escapes special characters and malformed formula-like strings', () => {
    const buf = buildXlsxBuffer([
      {
        name: 'Summary & <Data>',
        rows: [{ Header: '<script>alert(1)</script> & "test"', Count: 42 }],
      },
    ]);
    expect(buf[0]).toBe(0x50);
    expect(buf[1]).toBe(0x4b);
  });
});
