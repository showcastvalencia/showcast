const imagePattern = /\.(?:avif|jpe?g|png|webp)$/i;
const imageTypes = {
  'image/avif': 'avif', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'
};

export function photoExtension(type) {
  return Object.hasOwn(imageTypes, type) ? imageTypes[type] : '';
}

export function normalizePodiums(payload, site, feed) {
  if (payload?.version !== 1 || !Array.isArray(payload.tournaments)) {
    throw new Error('Formato de podios no válido');
  }

  function mediaUrl(value, tournamentId, variant) {
    if (typeof value !== 'string' || value.length > 800) return '';
    try {
      const url = new URL(value, site);
      if (url.username || url.password || url.hash || url.search) return '';
      if (url.origin === site.origin && url.pathname.startsWith(new URL('assets/', site).pathname)
          && imagePattern.test(url.pathname)) return url.href;
      const path = url.pathname.split('/');
      if (url.origin === feed.origin && path.length === 7
          && path.slice(0, 3).join('/') === '/api/hall-of-fame'
          && path[3] === tournamentId && path[4] === 'photo'
          && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(path[5]) && path[6] === variant) {
        return url.href;
      }
    } catch { /* Un campo opcional inválido se trata como foto ausente. */ }
    return '';
  }

  function readable(value, limit) {
    return typeof value === 'string' ? value.trim().slice(0, limit) : '';
  }

  const ids = new Set();
  const tournaments = [];
  for (const item of payload.tournaments) {
    if (item?.visible !== true || item.status !== 'published') continue;
    const id = item.id;
    if (typeof id !== 'string' || !/^[\w-]{1,100}$/.test(id) || ids.has(id)) continue;
    const title = readable(item.title, 160);
    const city = readable(item.city, 100);
    const date = item.date;
    if (!title || !city || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const instant = new Date(date + 'T00:00:00Z');
    if (!Number.isFinite(+instant) || instant.toISOString().slice(0, 10) !== date) continue;
    function normalizeCategory(group) {
      if (!Array.isArray(group?.podium)) return null;
      const podium = [];
      for (const rank of [1, 2, 3]) {
        const slots = group.podium.filter(entry => entry?.rank === rank);
        const team = readable(slots[0]?.team, 140);
        if (slots.length !== 1 || !team) return null;
        const original = mediaUrl(slots[0].photo?.original, id, 'original');
        podium.push({rank, team, original, thumbnail: original ? mediaUrl(slots[0].photo?.thumbnail, id, 'thumbnail') : ''});
      }
      return {id: readable(group.id, 40), name: readable(group.name, 80), podium};
    }
    const groups = Array.isArray(item.categories) && item.categories.length
      ? item.categories : [{id: 'general', name: '', podium: item.podium}];
    const categories = groups.slice(0, 8).map(normalizeCategory).filter(Boolean);
    if (!categories.length) continue;
    ids.add(id);
    tournaments.push({id, title, city, date, podium: categories[0].podium, categories});
  }
  return tournaments.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export function photoFilename(tournament, entry, type) {
  const slug = value => value.normalize('NFD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').slice(0, 55).replace(/^-|-$/g, '');
  return ['showcast', slug(tournament.city), slug(tournament.title), slug(tournament.category || ''), entry.rank, slug(entry.team)]
    .filter(Boolean).join('-') + '.' + photoExtension(type);
}
