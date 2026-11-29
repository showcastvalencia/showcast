(() => {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const endpoint = new URL(local ? '/api/team' : 'https://34.10.158.213.sslip.io/api/team', location.href);
  let previous, pending = false;

  function validPhoto(value) {
    if (value === '') return true;
    if (typeof value !== 'string') return false;
    try {
      const url = new URL(value);
      if (url.username || url.password || url.search || url.hash) return false;
      if (url.origin === endpoint.origin && /^\/api\/team\/photo\/[a-f0-9-]{36}$/.test(url.pathname)) return true;
      return url.origin === 'https://showcastvalencia.github.io' && /^\/showcast\/[^/]+\.(?:png|jpe?g|webp)$/i.test(url.pathname);
    } catch {
      return false;
    }
  }

  async function refresh() {
    if (pending || document.hidden) return;
    pending = true;
    try {
      const result = await fetch(endpoint, { credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000) });
      if (!result.ok) return;
      const { version, members } = await result.json();
      if (version !== 1 || !Array.isArray(members)) return;
      if (!members.every(row => row && ['id', 'first', 'last', 'role', 'bio'].every(key => typeof row[key] === 'string') &&
        validPhoto(row.photo) && row.socials && Object.values(row.socials).every(handle => typeof handle === 'string'))) return;
      const current = JSON.stringify(members);
      if (current === previous) return;
      previous = current;
      document.dispatchEvent(new CustomEvent('showcast:team', { detail: members }));
    } catch {
      // The last rendered profiles remain available if the API is offline.
    } finally {
      pending = false;
    }
  }

  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', refresh);
  setInterval(refresh, 30000);
  void refresh();
})();
