(() => {
  const hero = document.getElementById('top');
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const endpoint = new URL(local ? '/api/home-background' : 'https://34.10.158.213.sslip.io/api/home-background', location.href);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let current;
  let pending = false;
  let timer;

  function render(data) {
    hero.querySelector('.hero-background')?.remove();
    hero.classList.remove('has-hero-background');
    if (data.kind === 'original' || (data.kind === 'video' && reducedMotion.matches)) return;

    const media = document.createElement(data.kind === 'video' ? 'video' : 'img');
    media.className = 'hero-background';
    media.setAttribute('aria-hidden', 'true');
    if (data.kind === 'video') {
      media.defaultMuted = media.muted = true;
      media.autoplay = media.loop = media.playsInline = true;
      media.addEventListener('playing', () => {
        if (media.isConnected) hero.classList.add('has-hero-background');
      }, { once: true });
    } else {
      media.alt = '';
      media.addEventListener('load', () => {
        if (media.isConnected) hero.classList.add('has-hero-background');
      }, { once: true });
    }
    media.addEventListener('error', () => {
      if (!media.isConnected) return;
      media.remove();
      hero.classList.remove('has-hero-background');
      current = undefined;
    }, { once: true });
    hero.prepend(media);
    media.src = data.url;
    if (data.kind === 'video') void media.play().catch(() => {});
  }

  async function refresh() {
    if (pending || document.hidden) return;
    pending = true;
    try {
      const response = await fetch(endpoint, { credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000) });
      if (!response.ok) return;
      const data = await response.json();
      if (data?.version !== 1 || !['original', 'image', 'video'].includes(data.kind)) return;
      let next = { kind: 'original' };
      if (data.kind !== 'original') {
        if (data.mime !== (data.kind === 'video' ? 'video/mp4' : 'image/webp') || typeof data.url !== 'string') return;
        const source = new URL(data.url);
        if (source.origin !== endpoint.origin || source.username || source.password || source.search || source.hash ||
            !/^\/api\/home-background\/media\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(source.pathname)) return;
        next = { kind: data.kind, url: source.href };
      }
      if (current?.kind === next.kind && current?.url === next.url) return;
      current = next;
      const previousVideo = hero.querySelector('.hero-video');
      if (previousVideo) {
        previousVideo.pause();
        previousVideo.remove();
      }
      render(next);
    } catch {
      // Conserva el último fondo cargado durante un fallo temporal.
    } finally {
      pending = false;
    }
  }

  function schedule() {
    clearInterval(timer);
    if (document.hidden) return;
    void refresh();
    timer = setInterval(refresh, 30000);
  }
  reducedMotion.addEventListener('change', () => { if (current) render(current); });
  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('pageshow', schedule);
  schedule();
})();
