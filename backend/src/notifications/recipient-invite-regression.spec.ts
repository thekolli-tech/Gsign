import { SigningService } from '../signing/signing.service';
import { EmailService } from './email.service';
import { EmailProviderAdapter } from './email-provider.adapter';

describe('Agreement Recipient Email Notification Regression', () => {
  it('delivers invitation via Resend provider with sender/org details, deduplicates emails, and respects sequential vs parallel', async () => {
    const sentPayloads: any[] = [];
    const mockProvider: EmailProviderAdapter = {
      providerName: 'resend',
      isConfigured: () => true,
      send: jest.fn(async (input) => {
        sentPayloads.push(input);
        return { delivered: true, status: 'sent' as const, retryable: false, messageId: `msg_${sentPayloads.length}` };
      }),
    };

    const mockDb: any = {
      executeAsSuperAdmin: jest.fn(async (fn: any) => {
        const client = {
          query: jest.fn(async (sql: string) => {
            if (sql.includes('SELECT id, status')) return { rows: [] };
            if (sql.includes('INSERT INTO notification_outbox')) return { rows: [{ id: 'ob-1', status: 'pending', attempt_count: 0 }] };
            if (sql.includes('UPDATE notification_outbox')) return { rowCount: 1, rows: [{ attempt_count: 1, max_attempts: 3 }] };
            return { rows: [] };
          }),
        };
        return fn(client);
      }),
      executeWithTenantContext: jest.fn(async (_tenantId: string, fn: any) => {
        let recIdx = 0;
        const client = {
          query: jest.fn(async (sql: string) => {
            if (sql.includes('FROM agreements')) {
              return {
                rows: [{ id: 'agr-1', agreement_number: 'AGR-2026-001', template_type: 'Service Agreement', department: 'Legal', status: 'Awaiting OTP', document_hash: 'hash1' }],
              };
            }
            if (sql.includes('INSERT INTO signing_requests')) {
              return { rows: [{ id: 'req-1', sequential: true }] };
            }
            if (sql.includes('INSERT INTO signing_recipients')) {
              recIdx += 1;
              return {
                rows: [{
                  id: `rec-${recIdx}`,
                  name: `Recipient ${recIdx}`,
                  email: `r${recIdx}@example.com`,
                  signing_order: recIdx,
                  recipient_role: 'SIGNER',
                  token_expires_at: new Date(Date.now() + 86400000).toISOString(),
                }],
              };
            }
            if (sql.includes('SELECT name FROM tenants')) {
              return { rows: [{ name: 'Genemax IT Solutions' }] };
            }
            if (sql.includes('SELECT full_name FROM users')) {
              return { rows: [{ full_name: 'Kiran Kumar' }] };
            }
            return { rows: [] };
          }),
        };
        return fn(client);
      }),
    };

    const emailSvc = new EmailService(mockDb, undefined, mockProvider);
    const signingSvc = new SigningService(mockDb, {} as any, undefined, emailSvc);

    // Sequential with duplicate email: only 1st unique recipient notified
    const seqRes = await signingSvc.createSigningRequest(
      'tenant-1',
      { id: 'user-1', email: 'kiran@genemax.in' },
      {
        agreement_id: 'agr-1',
        sequential: true,
        recipients: [
          { name: 'Alice', email: 'alice@example.com', signing_order: 1 },
          { name: 'Alice Dup', email: 'ALICE@example.com', signing_order: 2 },
          { name: 'Bob', email: 'bob@example.com', signing_order: 2 },
        ],
      },
      'https://www.gsign.in',
    );

    expect(seqRes.recipients).toHaveLength(2); // Deduplicated ALICE@example.com
    expect(sentPayloads).toHaveLength(1); // Only order 1 notified in sequential mode
    expect(sentPayloads[0].html).toContain('Genemax IT Solutions');
    expect(sentPayloads[0].html).toContain('Kiran Kumar');
    expect(sentPayloads[0].html).toContain('AGR-2026-001');
    expect(sentPayloads[0].html).toContain('?token=');

    // Parallel: both notified
    sentPayloads.length = 0;
    await signingSvc.createSigningRequest(
      'tenant-1',
      { id: 'user-1', email: 'kiran@genemax.in' },
      {
        agreement_id: 'agr-1',
        sequential: false,
        recipients: [
          { name: 'Alice', email: 'alice@example.com', signing_order: 1 },
          { name: 'Bob', email: 'bob@example.com', signing_order: 2 },
        ],
      },
      'https://www.gsign.in',
    );
    expect(sentPayloads).toHaveLength(2);
  });
});
