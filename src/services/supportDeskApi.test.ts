import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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

  it('configures official GSIGN WhatsApp support link and prefilled message in SupportDeskView', () => {
    const viewSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/views/SupportDeskView.tsx'),
      'utf8',
    );
    assert.ok(viewSource.includes('+91 88844 30619'));
    assert.ok(viewSource.includes('https://wa.me/918884430619?text='));
    assert.ok(
      viewSource.includes('Hello GSIGN Support Team, I need assistance with GSIGN. Please help me.'),
    );
    assert.ok(viewSource.includes('Contact GSIGN Team on WhatsApp'));
  });
});
