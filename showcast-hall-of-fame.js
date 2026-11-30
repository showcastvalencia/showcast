import {normalizePodiums, photoExtension, photoFilename} from './showcast-hall-of-fame-data.js';

const wall = document.getElementById('muro-de-la-fama');
const viewer = document.querySelector('.fame-viewer');
const {t, locale} = window.ShowCastI18n;
const select = (selector, root = wall) => root.querySelector(selector);
const state = select('.fame-state');
const podium = select('.fame-podium');
const cityFilter = select('[data-fame-city-filter]');
const yearFilter = select('[data-fame-year-filter]');
const tournamentSelect = select('[data-fame-tournament]');
const stage = select('.fame-viewer-stage', viewer);
const image = select('img', stage);
const photoStatus = select('[data-fame-photo-status]', viewer);
const zoom = select('[data-fame-zoom]', viewer);
const download = select('[data-fame-download]', viewer);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const site = new URL('./', location.href);
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const demo = local && new URLSearchParams(location.search).get('muro') === 'demo';
const feed = new URL(demo ? 'fixtures/muro-de-la-fama.json' : '/api/hall-of-fame',
  local ? site : 'https://34.10.158.213.sslip.io');

let tournaments = [];
let shown = [];
let selectedId = '';
let result = 'loading';
let requestInProgress = false;
let started = false;
let signature = '';
let activePhoto;
let photoIndex = 0;
let currentBlob;
let currentObjectUrl;
let photoRequest;
let closeTimer;
let pointerStart;
const originals = new Map();

function fillOptions(control, items, preferred) {
  control.replaceChildren(...items.map(([value, label]) => {
    const option = new Option(label, value);
    option.dataset.i18nSkip = '';
    return option;
  }));
  if (items.some(([value]) => value === preferred)) control.value = preferred;
}

function renderFilters() {
  const cities = [...new Set(tournaments.map(item => item.city))].sort((a,b) => a.localeCompare(b, locale()));
  const years = [...new Set(tournaments.map(item => item.date.slice(0,4)))].reverse();
  cityFilter.parentElement.hidden = cities.length < 2;
  yearFilter.parentElement.hidden = years.length < 2;
  fillOptions(cityFilter, [['', t('fame.allCities', 'Todas las localidades')], ...cities.map(city => [city, city])], cityFilter.value);
  fillOptions(yearFilter, [['', t('fame.allYears', 'Todos los años')], ...years.map(year => [year, year])], yearFilter.value);
}

function photoCard(tournament, entry) {
  const card = document.createElement('li');
  card.className = 'fame-card';
  card.dataset.rank = entry.rank;

  const rank = document.createElement('p');
  rank.className = 'fame-rank';
  const medal = document.createElement('span');
  medal.setAttribute('aria-hidden', 'true');
  medal.textContent = entry.rank === 1 ? '♛' : '🏅︎';
  rank.append(medal, rankLabel(entry.rank));

  const photo = document.createElement(entry.original ? 'button' : 'div');
  photo.className = 'fame-photo';
  if (entry.original) {
    photo.type = 'button';
    photo.setAttribute('aria-label', t('fame.open', 'Ver foto de {team}', {team: entry.team}));
    photo.addEventListener('click', () => openPhoto(tournament, entry.rank - 1));
  }
  const placeholder = document.createElement('span');
  placeholder.textContent = entry.original && !entry.thumbnail
    ? t('fame.openShort', 'Ver foto') : t('fame.noPhoto', 'Foto no disponible');
  photo.append(placeholder);
  if (entry.thumbnail) {
    const thumbnail = document.createElement('img');
    thumbnail.alt = '';
    thumbnail.loading = 'lazy';
    thumbnail.decoding = 'async';
    thumbnail.addEventListener('load', () => { placeholder.hidden = true; }, {once: true});
    thumbnail.addEventListener('error', () => thumbnail.remove(), {once: true});
    thumbnail.src = entry.thumbnail;
    photo.append(thumbnail);
  }

  const name = document.createElement('h5');
  name.className = 'fame-team';
  name.dataset.i18nSkip = '';
  name.textContent = entry.team;
  card.append(rank, photo, name);
  if (entry.rank < 3) {
    const award = document.createElement('p');
    award.className = 'fame-award';
    award.textContent = entry.rank === 1 ? t('fame.champions', 'Campeones') : t('fame.runnersUp', 'Subcampeones');
    card.append(award);
  }
  return card;
}

function rankLabel(rank) {
  return t('fame.rank' + rank, ['1.º puesto', '2.º puesto', '3.º puesto'][rank - 1]);
}

function renderPodium() {
  shown = tournaments.filter(item => (!cityFilter.value || item.city === cityFilter.value)
    && (!yearFilter.value || item.date.startsWith(yearFilter.value + '-')));
  const tournament = shown.find(item => item.id === selectedId) || shown.at(-1);
  selectedId = tournament?.id || '';
  fillOptions(tournamentSelect, shown.length ? [...shown].reverse().map(item => [item.id, item.title])
    : [['', t('fame.noMatches', 'Sin torneos para estos filtros')]], selectedId);
  tournamentSelect.disabled = !tournament;

  const index = shown.indexOf(tournament);
  select('[data-fame-step="-1"]').disabled = index <= 0;
  select('[data-fame-step="1"]').disabled = index < 0 || index >= shown.length - 1;
  select('.fame-tournament-heading').hidden = !tournament;
  select('.fame-content').hidden = !tournaments.length;
  podium.hidden = !tournament;
  state.hidden = !!tournament;
  state.textContent = {
    loading: t('fame.loading', 'Cargando podios…'),
    unavailable: t('fame.unavailable', 'El historial no está disponible ahora mismo.'),
    empty: t('fame.empty', 'Todavía no hay podios publicados.'),
    ready: t('fame.noMatches', 'Sin torneos para estos filtros')
  }[result];

  if (!tournament) {
    podium.replaceChildren();
    return;
  }
  select('[data-fame-title]').textContent = tournament.title;
  select('[data-fame-city]').textContent = tournament.city;
  const date = select('[data-fame-date]');
  date.dateTime = tournament.date;
  date.textContent = new Intl.DateTimeFormat(locale(), {dateStyle: 'long', timeZone: 'UTC'})
    .format(new Date(tournament.date + 'T00:00:00Z'));
  podium.replaceChildren(...tournament.podium.map(entry => photoCard(tournament, entry)));
}

async function refresh() {
  if (requestInProgress || document.hidden) return;
  requestInProgress = true;
  try {
    const response = await fetch(feed, {credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000)});
    const notDeployed = response.status === 404 && !demo;
    if (!response.ok && !notDeployed) throw new Error('Catálogo no disponible');
    const next = notDeployed ? [] : normalizePodiums(await response.json(), site, feed);
    const key = JSON.stringify(next);
    if (key === signature) return;
    if (viewer.open) viewer.close();
    signature = key;
    tournaments = next;
    result = next.length ? 'ready' : 'empty';
    renderFilters();
    renderPodium();
  } catch {
    if (!tournaments.length) {
      result = 'unavailable';
      renderPodium();
    }
  } finally {
    requestInProgress = false;
  }
}

function start() {
  if (started) return;
  started = true;
  renderPodium();
  void refresh();
  if (!demo) {
    setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
  }
}

select('.fame-demo').hidden = !demo;
const nearby = new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting) {
    nearby.disconnect();
    start();
  }
}, {rootMargin: '250px'});
nearby.observe(wall);

for (const filter of [cityFilter, yearFilter]) filter.addEventListener('change', renderPodium);
tournamentSelect.addEventListener('change', () => {
  selectedId = tournamentSelect.value;
  renderPodium();
});
for (const button of wall.querySelectorAll('[data-fame-step]')) {
  button.addEventListener('click', () => {
    const next = shown[shown.findIndex(item => item.id === selectedId) + Number(button.dataset.fameStep)];
    if (next) {
      selectedId = next.id;
      renderPodium();
    }
  });
}

function resetImage() {
  photoRequest?.abort();
  photoRequest = undefined;
  image.hidden = true;
  image.removeAttribute('src');
  if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl);
  currentObjectUrl = undefined;
  currentBlob = undefined;
  zoom.disabled = true;
  download.disabled = true;
  zoom.setAttribute('aria-pressed', 'false');
  stage.classList.remove('is-zoomed');
  stage.scrollTo(0, 0);
}

function renderPhotoLabels() {
  const entry = activePhoto.podium[photoIndex];
  select('[data-fame-photo-tournament]', viewer).textContent = activePhoto.title;
  select('#fame-photo-team', viewer).textContent = entry.team;
  select('[data-fame-photo-rank]', viewer).textContent = rankLabel(entry.rank);
  select('[data-fame-photo-count]', viewer).textContent = (photoIndex + 1) + ' / 3';
  image.alt = t('fame.teamPhoto', 'Foto de {team}', {team: entry.team});
}

async function showPhoto() {
  resetImage();
  renderPhotoLabels();
  const entry = activePhoto.podium[photoIndex];
  photoStatus.hidden = false;
  photoStatus.textContent = entry.original ? t('fame.photoLoading', 'Cargando fotografía…')
    : t('fame.noPhoto', 'Foto no disponible');
  if (!entry.original) return;

  const request = new AbortController();
  photoRequest = request;
  try {
    let blob = originals.get(entry.original);
    if (!blob) {
      const response = await fetch(entry.original, {credentials: 'omit', redirect: 'error',
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)])});
      if (!response.ok) throw new Error('Foto no disponible');
      blob = await response.blob();
      if (!blob.size || !photoExtension(blob.type)) throw new Error('Formato de foto no admitido');
    }
    if (request.signal.aborted) return;
    currentObjectUrl = URL.createObjectURL(blob);
    image.src = currentObjectUrl;
    await image.decode();
    if (request.signal.aborted) return;
    originals.set(entry.original, blob);
    currentBlob = blob;
    image.hidden = false;
    photoStatus.hidden = true;
    zoom.disabled = false;
    download.disabled = false;
  } catch {
    if (!request.signal.aborted) photoStatus.textContent = t('fame.photoError', 'No se pudo cargar la fotografía original.');
  }
}

function openPhoto(tournament, index) {
  activePhoto = tournament;
  photoIndex = index;
  viewer.showModal();
  void showPhoto();
}

function stepPhoto(step) {
  photoIndex = (photoIndex + step + 3) % 3;
  void showPhoto();
}

function closePhoto() {
  if (!viewer.open || viewer.classList.contains('is-closing')) return;
  if (motion.matches) viewer.close();
  else {
    viewer.classList.add('is-closing');
    closeTimer = setTimeout(() => viewer.close(), 160);
  }
}

select('[data-fame-close]', viewer).addEventListener('click', closePhoto);
viewer.addEventListener('cancel', event => {
  event.preventDefault();
  closePhoto();
});
viewer.addEventListener('close', () => {
  clearTimeout(closeTimer);
  viewer.classList.remove('is-closing');
  resetImage();
  originals.clear();
  activePhoto = undefined;
  pointerStart = undefined;
});
for (const button of viewer.querySelectorAll('[data-fame-photo-step]')) {
  button.addEventListener('click', () => stepPhoto(Number(button.dataset.famePhotoStep)));
}
viewer.addEventListener('keydown', event => {
  if (stage.classList.contains('is-zoomed') || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  stepPhoto(event.key === 'ArrowLeft' ? -1 : 1);
});
stage.addEventListener('pointerdown', event => {
  if (event.isPrimary && !stage.classList.contains('is-zoomed')) pointerStart = {x: event.clientX, y: event.clientY};
});
stage.addEventListener('pointerup', event => {
  if (!event.isPrimary || !pointerStart) return;
  const x = event.clientX - pointerStart.x;
  const y = event.clientY - pointerStart.y;
  pointerStart = undefined;
  if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.4) stepPhoto(x < 0 ? 1 : -1);
});
stage.addEventListener('pointercancel', () => { pointerStart = undefined; });
image.draggable = false;

zoom.addEventListener('click', () => {
  const zoomed = stage.classList.toggle('is-zoomed');
  zoom.setAttribute('aria-pressed', String(zoomed));
  if (!zoomed) stage.scrollTo(0, 0);
});

download.addEventListener('click', () => {
  if (!currentBlob) return;
  window.descargarBlob(currentBlob, photoFilename(activePhoto, activePhoto.podium[photoIndex], currentBlob.type));
});

document.addEventListener('showcast:language', () => {
  renderFilters();
  renderPodium();
  if (viewer.open && activePhoto) renderPhotoLabels();
});
