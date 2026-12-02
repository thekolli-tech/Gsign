import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { api } from './api.ts';

describe('HR, Vault, Onboarding & Operations Frontend API Contracts', () => {
  it('calls employees, vault, onboarding, public portal, and operations endpoints cleanly', async () => {
    const calls: Array<{ url: string; method: string; credentials?: RequestCredentials }> = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      calls.push({ url, method: init?.method || 'GET', credentials: init?.credentials });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    try {
      await api.listEmployees({ search: 'Priya' });
      await api.createEmployeeFromOffer('agr-1');
      await api.listVaultDocuments({ category: 'Identity documents' });
      await api.listOnboardings({ status: 'Awaiting Documents' });
      await api.getPublicOnboardingPortal('tok-123');
      await api.getOperationsDashboard();
      await api.listOperationalNotes({ target_type: 'employee' });

      assert.equal(calls.length, 7);
      assert.ok(calls[0].url.includes('/employees?search=Priya'));
      assert.equal(calls[0].credentials, 'include');
      assert.equal(calls[1].method, 'POST');
      assert.ok(calls[1].url.includes('/employees/from-offer/agr-1'));
      assert.ok(calls[4].url.includes('/onboarding/portal/tok-123'));
      assert.equal(calls[4].credentials, undefined);
      assert.ok(calls[5].url.includes('/operations/dashboard'));
      assert.ok(calls[6].url.includes('/operations/notes'));
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
