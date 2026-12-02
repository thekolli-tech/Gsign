/**
 * Extracts a signing portal token from either `/sign?token=<token>` or `/sign/<token>`.
 */
export function extractSigningTokenFromLocation(pathname: string, search: string): string | null {
  try {
    const queryToken = new URLSearchParams(search).get('token')?.trim();
    if (queryToken) return queryToken;
  } catch {
    // ignore malformed query strings
  }

  const match = pathname.match(/^\/sign\/([^/?#]+)\/?$/i);
  if (match?.[1]) {
    try {
      const decoded = decodeURIComponent(match[1]).trim();
      return decoded || null;
    } catch {
      return match[1].trim() || null;
    }
  }

  return null;
}

/**
 * Returns the cleaned URL after closing the signing portal modal, or null if no cleanup is needed.
 */
export function getCleanedSigningUrl(pathname: string, search: string): string | null {
  if (/^\/sign\/[^/?#]+\/?$/i.test(pathname)) {
    return search || '/';
  }
  try {
    const params = new URLSearchParams(search);
    if (params.has('token')) {
      params.delete('token');
      const nextSearch = params.toString();
      return `${pathname}${nextSearch ? `?${nextSearch}` : ''}`;
    }
  } catch {
    // ignore malformed query strings
  }
  return null;
}

export interface PopStateNavigationResult<TView extends string> {
  activeView: TView;
  signingToken: string | null;
  recipientModalOpen: boolean;
  shouldReplaceHistory: boolean;
}

/**
 * Resolves activeView, signingToken, and modal state during browser popstate navigation
 * without triggering duplicate history entries.
 */
export function resolvePopStateNavigation<TView extends string>(params: {
  stateView?: TView;
  pathname: string;
  search: string;
  isAuthenticated: boolean;
  isPublicView: (view: TView) => boolean;
  getViewFromPath: (pathname: string) => TView | null;
  defaultAuthenticatedView: TView;
  defaultPublicView: TView;
  blockedAuthenticatedViews?: readonly TView[];
}): PopStateNavigationResult<TView> {
  let targetView: TView =
    params.stateView ?? params.getViewFromPath(params.pathname) ?? params.defaultPublicView;
  let shouldReplaceHistory = false;

  const blocked = params.blockedAuthenticatedViews ?? [];
  if (params.isAuthenticated && blocked.includes(targetView)) {
    targetView = params.defaultAuthenticatedView;
    shouldReplaceHistory = true;
  } else if (!params.isAuthenticated && !params.isPublicView(targetView)) {
    targetView = params.defaultPublicView;
    shouldReplaceHistory = true;
  }

  const signingToken = extractSigningTokenFromLocation(params.pathname, params.search);
  return {
    activeView: targetView,
    signingToken,
    recipientModalOpen: Boolean(signingToken),
    shouldReplaceHistory,
  };
}
