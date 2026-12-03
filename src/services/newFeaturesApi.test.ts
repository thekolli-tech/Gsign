import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { api } from './api.ts';

describe('New Features Frontend API Contracts', () => {
  it('calls interview appointments, AI risk review, share links, and draft review endpoints', async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      calls.push({ url, method: init?.method || 'GET' });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    try {
      await api.listInterviewAppointments({ status: 'Scheduled' });
      await api.scheduleInterviewAppointment({ submission_id: 's1' });
      await api.runAiAgreementReview({ agreementId: 'ag1' });
      await api.createAgreementShareLink('ag1', { allow_download: true });
      await api.emailCompletedAgreement('ag1', { recipient_email: 'a@b.com' });
      await api.listDraftReviews('Under Review');
      await api.createDraftReview({ title: 'MSA Draft' });

      assert.equal(calls.length, 7);
      assert.ok(calls[0].url.includes('/interview-forms/appointments?status=Scheduled'));
      assert.equal(calls[1].method, 'POST');
      assert.ok(calls[2].url.includes('/ai/agreement-review'));
      assert.ok(calls[3].url.includes('/documents/agreements/ag1/share-links'));
      assert.ok(calls[4].url.includes('/documents/agreements/ag1/email-completed'));
      assert.ok(calls[5].url.includes('/agreements/draft-reviews'));
      assert.equal(calls[6].method, 'POST');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
