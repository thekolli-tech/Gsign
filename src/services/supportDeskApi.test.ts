import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { api } from './api.ts';

describe('Support Desk Frontend API Contracts', () => {
  it('calls support-desk dashboard, tickets, kb, and feature-requests endpoints with credentials=include', async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      calls.push({ url, method: init?.method || 'GET' });
      assert.equal(init?.credentials, 'include');
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      await api.getSupportDashboard();
      await api.getMySupportTickets({ status: 'open', search: 'TKT' });
      await api.getAllSupportTickets({ priority: 'urgent', overdue: true });
      await api.getSupportKbArticles({ search: 'MFA' });
      await api.getSupportFeatureRequests();
      await api.createSupportFeatureRequest({ title: 'Dark charts', description: 'Support dark mode charts' });

      assert.deepEqual(
        calls.map((c) => `${c.method} ${c.url}`),
        [
          'GET /api/v1/support-desk/dashboard',
          'GET /api/v1/support-desk/tickets/my?search=TKT&status=open',
          'GET /api/v1/support-desk/tickets?priority=urgent&overdue=true',
          'GET /api/v1/support-desk/kb?search=MFA',
          'GET /api/v1/support-desk/feature-requests',
          'POST /api/v1/support-desk/feature-requests',
        ],
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
