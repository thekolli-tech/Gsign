import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractSigningTokenFromLocation,
  getCleanedSigningUrl,
  resolvePopStateNavigation,
} from './signingRoute.ts';

describe('Signing Route Token Extraction', () => {
  it('extracts token from query parameter /sign?token=...', () => {
    assert.equal(extractSigningTokenFromLocation('/sign', '?token=tok_abc_123'), 'tok_abc_123');
    assert.equal(extractSigningTokenFromLocation('/', '?token=tok_root_456'), 'tok_root_456');
  });

  it('extracts token from path parameter /sign/:token consistently', () => {
    assert.equal(extractSigningTokenFromLocation('/sign/nonexistent-test', ''), 'nonexistent-test');
    assert.equal(extractSigningTokenFromLocation('/sign/tok_path_789/', ''), 'tok_path_789');
    assert.equal(extractSigningTokenFromLocation('/sign/tok%20encoded', ''), 'tok encoded');
  });

  it('returns null when no signing token is present', () => {
    assert.equal(extractSigningTokenFromLocation('/sign', ''), null);
    assert.equal(extractSigningTokenFromLocation('/signin', ''), null);
    assert.equal(extractSigningTokenFromLocation('/apply/form-123', ''), null);
  });

  it('cleans signing token from both path and query URLs when closing modal', () => {
    assert.equal(getCleanedSigningUrl('/sign/nonexistent-test', ''), '/');
    assert.equal(getCleanedSigningUrl('/sign', '?token=abc'), '/sign');
    assert.equal(getCleanedSigningUrl('/sign', '?token=abc&foo=bar'), '/sign?foo=bar');
    assert.equal(getCleanedSigningUrl('/dashboard', ''), null);
  });

  it('synchronizes activeView, signingToken, and recipientModalOpen on popstate into and out of signing URLs', () => {
    const publicViews = new Set(['landing', 'signin', 'pricing']);
    const getViewFromPath = (p: string) => (p === '/pricing' ? 'pricing' : p === '/signin' ? 'signin' : null);

    // Back/forward into /sign/:token opens modal with extracted token
    assert.deepEqual(
      resolvePopStateNavigation({
        stateView: 'landing',
        pathname: '/sign/tok_path_123',
        search: '',
        isAuthenticated: false,
        isPublicView: (v) => publicViews.has(v),
        getViewFromPath,
        defaultAuthenticatedView: 'dashboard',
        defaultPublicView: 'landing',
        blockedAuthenticatedViews: ['signin'],
      }),
      {
        activeView: 'landing',
        signingToken: 'tok_path_123',
        recipientModalOpen: true,
        shouldReplaceHistory: false,
      },
    );

    // Back/forward into /sign?token=... opens modal with extracted token
    assert.deepEqual(
      resolvePopStateNavigation({
        stateView: 'landing',
        pathname: '/sign',
        search: '?token=tok_query_456',
        isAuthenticated: false,
        isPublicView: (v) => publicViews.has(v),
        getViewFromPath,
        defaultAuthenticatedView: 'dashboard',
        defaultPublicView: 'landing',
        blockedAuthenticatedViews: ['signin'],
      }),
      {
        activeView: 'landing',
        signingToken: 'tok_query_456',
        recipientModalOpen: true,
        shouldReplaceHistory: false,
      },
    );

    // Back/forward out of signing URL closes modal and clears signingToken
    assert.deepEqual(
      resolvePopStateNavigation({
        stateView: 'pricing',
        pathname: '/pricing',
        search: '',
        isAuthenticated: false,
        isPublicView: (v) => publicViews.has(v),
        getViewFromPath,
        defaultAuthenticatedView: 'dashboard',
        defaultPublicView: 'landing',
        blockedAuthenticatedViews: ['signin'],
      }),
      {
        activeView: 'pricing',
        signingToken: null,
        recipientModalOpen: false,
        shouldReplaceHistory: false,
      },
    );

    // Authenticated user popping back onto signin redirects to dashboard with replaceHistory
    assert.deepEqual(
      resolvePopStateNavigation({
        stateView: 'signin',
        pathname: '/signin',
        search: '',
        isAuthenticated: true,
        isPublicView: (v) => publicViews.has(v),
        getViewFromPath,
        defaultAuthenticatedView: 'dashboard',
        defaultPublicView: 'landing',
        blockedAuthenticatedViews: ['signin'],
      }),
      {
        activeView: 'dashboard',
        signingToken: null,
        recipientModalOpen: false,
        shouldReplaceHistory: true,
      },
    );
  });
});
