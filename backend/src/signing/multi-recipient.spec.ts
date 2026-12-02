import * as assert from 'node:assert/strict';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { SigningService } from './signing.service';

async function runTests() {
  const sentEmails: Array<{ to: string; template: string }> = [];
  const emittedWebhooks: Array<{ event: string; payload: any }> = [];

  const mockEmail = {
    sendNotification: async (params: any) => {
      sentEmails.push({ to: params.to, template: params.template });
      return { outboxId: 'out-1', delivered: true, deliveryStatus: 'sent', retryable: false };
    },
  } as any;

  const mockWebhooks = {
    emitEvent: async (_tenantId: string, event: string, payload: any) => {
      emittedWebhooks.push({ event, payload });
    },
  } as any;

  // 1. Reject creating a signing request with only VIEWER / CC recipients
  const mockDb1 = {
    executeWithTenantContext: async (_tid: string, fn: any) =>
      fn({
        query: async (sql: string) => {
          if (sql.includes('FROM agreements')) {
            return {
              rows: [
                {
                  id: 'agr-1',
                  agreement_number: 'AGR-2026-0001',
                  template_type: 'NDA',
                  department: 'Legal',
                  status: 'Draft',
                },
              ],
            };
          }
          return { rows: [] };
        },
      }),
  } as any;
  const svc1 = new SigningService(mockDb1, {} as any, undefined, mockEmail, undefined, undefined, undefined, undefined, mockWebhooks);
  await assert.rejects(
    () =>
      svc1.createSigningRequest(
        'tenant-1',
        { id: 'u1', email: 'owner@acme.in' },
        {
          agreement_id: 'agr-1',
          sequential: true,
          recipients: [
            { name: 'Viewer One', email: 'viewer@acme.in', recipient_role: 'VIEWER', signing_order: 1 },
            { name: 'CC One', email: 'cc@acme.in', recipient_role: 'CC', signing_order: 2 },
          ],
        },
        'https://www.gsign.in',
      ),
    BadRequestException,
  );

  // 2. Sequential signing dispatch: only Order #1 Signer (+ passive VIEWER/CC) notified initially; Order #2 queued
  let insertCount = 0;
  const mockDb2 = {
    executeWithTenantContext: async (_tid: string, fn: any) =>
      fn({
        query: async (sql: string, params: any[] = []) => {
          if (sql.includes('FROM agreements')) {
            return {
              rows: [
                {
                  id: 'agr-1',
                  agreement_number: 'AGR-2026-0001',
                  template_type: 'MSA',
                  department: 'Sales',
                  status: 'Draft',
                  document_hash: 'hash-1',
                },
              ],
            };
          }
          if (sql.includes('INSERT INTO signing_requests')) {
            return { rows: [{ id: 'sreq-1', agreement_id: 'agr-1', sequential: true, status: 'ACTIVE' }] };
          }
          if (sql.includes('INSERT INTO signing_recipients')) {
            insertCount += 1;
            return {
              rows: [
                {
                  id: `rec-${insertCount}`,
                  name: params[3],
                  email: params[4],
                  signing_order: params[5],
                  is_required: params[6],
                  recipient_role: params[8],
                  token_expires_at: params[10],
                  invite_sent_at: params[11],
                  status: 'PENDING',
                },
              ],
            };
          }
          return { rows: [] };
        },
      }),
  } as any;

  sentEmails.length = 0;
  const svc2 = new SigningService(mockDb2, {} as any, undefined, mockEmail, undefined, undefined, undefined, undefined, mockWebhooks);
  const seqRes = await svc2.createSigningRequest(
    'tenant-1',
    { id: 'u1', email: 'owner@acme.in' },
    {
      agreement_id: 'agr-1',
      sequential: true,
      recipients: [
        { name: 'Signer One', email: 's1@acme.in', recipient_role: 'SIGNER', signing_order: 1 },
        { name: 'Approver Two', email: 'a2@acme.in', recipient_role: 'APPROVER', signing_order: 2 },
        { name: 'CC Legal', email: 'cc@acme.in', recipient_role: 'CC', signing_order: 3 },
      ],
    },
    'https://www.gsign.in',
  );

  assert.equal(seqRes.recipients.length, 3);
  assert.equal(sentEmails.some((e) => e.to === 's1@acme.in'), true);
  assert.equal(sentEmails.some((e) => e.to === 'a2@acme.in'), false);
  assert.equal(seqRes.email_delivery.find((d: any) => d.recipient_email === 'a2@acme.in')?.status, 'queued_sequential');

  // 3. Parallel signing dispatch: all signers notified immediately
  sentEmails.length = 0;
  const parRes = await svc2.createSigningRequest(
    'tenant-1',
    { id: 'u1', email: 'owner@acme.in' },
    {
      agreement_id: 'agr-1',
      sequential: false,
      recipients: [
        { name: 'Signer One', email: 's1@acme.in', recipient_role: 'SIGNER', signing_order: 1 },
        { name: 'Signer Two', email: 's2@acme.in', recipient_role: 'SIGNER', signing_order: 2 },
      ],
    },
    'https://www.gsign.in',
  );
  assert.equal(parRes.recipients.length, 2);
  assert.equal(sentEmails.some((e) => e.to === 's1@acme.in'), true);
  assert.equal(sentEmails.some((e) => e.to === 's2@acme.in'), true);

  // 4. VIEWER/CC cannot submit signature or reject
  const mockDbViewer = {
    executeAsSuperAdmin: async (fn: any) =>
      fn({
        query: async () => ({
          rows: [{ id: 'rec-v', tenant_id: 'tenant-1', signing_request_id: 'sreq-1', agreement_id: 'agr-1' }],
        }),
      }),
    executeWithTenantContext: async (_tid: string, fn: any) =>
      fn({
        query: async (sql: string) => {
          if (sql.includes('FROM signing_requests')) {
            return { rows: [{ id: 'sreq-1', sequential: true, status: 'ACTIVE', expires_at: new Date(Date.now() + 86400000).toISOString() }] };
          }
          if (sql.includes('FROM agreements')) {
            return { rows: [{ id: 'agr-1', status: 'Awaiting signature' }] };
          }
          if (sql.includes('FROM signing_recipients') && sql.includes('WHERE id =')) {
            return {
              rows: [
                {
                  id: 'rec-v',
                  email: 'viewer@acme.in',
                  recipient_role: 'VIEWER',
                  status: 'VIEWED',
                  token_expires_at: new Date(Date.now() + 86400000).toISOString(),
                },
              ],
            };
          }
          return { rows: [] };
        },
      }),
  } as any;
  const mockRedis = { incr: async () => 1, expire: async () => true } as any;
  const svcViewer = new SigningService(mockDbViewer, mockRedis, undefined, mockEmail, undefined, undefined, undefined, undefined, mockWebhooks);
  await assert.rejects(
    () => svcViewer.rejectSigning('raw-tok-1234567890abcdef', { reason: 'Cannot reject' }),
    ForbiddenException,
  );

  if (typeof describe !== 'function') {
    console.log('ALL MULTI-RECIPIENT SIGNING TESTS PASSED');
  }
}

if (typeof describe === 'function') {
  describe('Multi-Recipient Signing', () => {
    it('passes all sequential, parallel, role, and decline workflow tests', async () => {
      await runTests();
    });
  });
} else {
  runTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
