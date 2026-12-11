/**
 * Live auto-update watcher for both Web and Capacitor Android WebView.
 * Detects when a new Vite bundle hash is deployed on https://www.gsign.in
 * and reloads automatically so web and mobile app stay in sync.
 */
function getCurrentEntryScriptSrc(): string | null {
  if (typeof document === 'undefined') return null;
  const scripts = Array.from(document.querySelectorAll('script[type="module"]'));
  for (const s of scripts) {
    const src = s.getAttribute('src');
    if (src && src.includes('/assets/')) return src;
  }
  return null;
}

export function initAutoUpdateWatcher(): () => void {
  if (typeof window === 'undefined') return () => {};
  const currentSrc = getCurrentEntryScriptSrc();
  if (!currentSrc) return () => {};

  let checking = false;
  const checkForUpdate = async () => {
    if (checking) return;
    checking = true;
    try {
      const res = await fetch(`/index.html?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;
      const html = await res.text();
      const match = html.match(/src="([^"]*\/assets\/[^"]+\.js)"/);
      if (match && match[1] && match[1] !== currentSrc) {
        window.location.reload();
      }
    } catch {
      // Ignore offline/network errors during background update check
    } finally {
      checking = false;
    }
  };

  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdate();
    }
  };
  const onFocus = () => {
    void checkForUpdate();
  };

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('focus', onFocus);
  const timer = window.setInterval(() => void checkForUpdate(), 3 * 60 * 1000);

  return () => {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('focus', onFocus);
    window.clearInterval(timer);
  };
}
