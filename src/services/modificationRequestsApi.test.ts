import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { api } from './api.ts';

describe('Modification Requests Frontend API Contracts', () => {
  it('calls owner modification-request endpoints with credentials=include and portal endpoints cleanly', async () => {
    const calls: Array<{ url: string; method: string; credentials?: RequestCredentials }> = [];
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      calls.push({ url, method: init?.method || 'GET', credentials: init?.credentials });
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      await api.getPendingModificationRequests();
      await api.getAgreementModificationRequests('agr-1');
      await api.approveModificationRequest('agr-1', 'req-1', { apply_correction: true, updated_content: 'v2' });
      await api.rejectModificationRequest('agr-1', 'req-2', 'Not applicable');
      await api.reviewUpdatedAgreementVersion('tok-123', 2);

      assert.deepEqual(
        calls.map((c) => `${c.method} ${c.url}`),
        [
          'GET /api/v1/agreements/modification-requests/pending',
          'GET /api/v1/agreements/agr-1/modification-requests',
          'POST /api/v1/agreements/agr-1/modification-requests/req-1/approve',
          'POST /api/v1/agreements/agr-1/modification-requests/req-2/reject',
          'POST /api/v1/signing/portal/tok-123/review-version',
        ],
      );
      assert.equal(calls[0].credentials, 'include');
      assert.equal(calls[1].credentials, 'include');
      assert.equal(calls[2].credentials, 'include');
      assert.equal(calls[3].credentials, 'include');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
