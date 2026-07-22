/* global maplibregl */
let venues = [];
let map;
let siteDate = null;

const listEl = document.getElementById('list');
const qEl = document.getElementById('q');
const onlyAvailEl = document.getElementById('onlyAvail');
const overlayEl = document.getElementById('overlay');

// ---- Minimal 4-colour basemap style --------------------------------------
// Only water, greenery, roads and buildings are drawn, plus place-name labels.
const CREAM = '#e8edeb'; // land / background (cool green-grey)
const GREEN = '#a4c4a8'; // greenery: parks, woods, grass
const WATER = '#bcd7dc'; // water bodies
const PAPER = '#fbfdfc'; // roads + buildings
const LABEL = '#2f5d3a'; // place-name ink (deep green)

const STYLE = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    openmaptiles: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
  },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': CREAM } },
    { id: 'park', type: 'fill', source: 'openmaptiles', 'source-layer': 'park',
      paint: { 'fill-color': GREEN } },
    { id: 'landcover', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover',
      filter: ['match', ['get', 'class'], ['wood', 'grass'], true, false],
      paint: { 'fill-color': GREEN, 'fill-opacity': 0.85 } },
    { id: 'landuse-green', type: 'fill', source: 'openmaptiles', 'source-layer': 'landuse',
      filter: ['match', ['get', 'class'], ['grass', 'cemetery', 'recreation_ground', 'park', 'pitch'], true, false],
      paint: { 'fill-color': GREEN, 'fill-opacity': 0.85 } },
    { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water',
      paint: { 'fill-color': WATER } },
    { id: 'roads', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation',
      filter: ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': PAPER,
        'line-width': [
          'interpolate', ['exponential', 1.4], ['zoom'],
          8, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 1.5, 0.4],
          14, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 6, ['secondary', 'tertiary'], 4, 2],
          18, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 22, ['secondary', 'tertiary'], 16, 10],
        ],
      } },
    { id: 'buildings', type: 'fill', source: 'openmaptiles', 'source-layer': 'building',
      minzoom: 13, paint: { 'fill-color': PAPER } },
    { id: 'place-major', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place',
      minzoom: 8,
      filter: ['match', ['get', 'class'], ['city', 'town'], true, false],
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Regular'],
        'text-max-width': 7,
        'text-size': ['interpolate', ['linear'], ['zoom'],
          9, ['match', ['get', 'class'], 'city', 13, 11],
          14, ['match', ['get', 'class'], 'city', 20, 15]],
      },
      paint: { 'text-color': LABEL, 'text-halo-color': CREAM, 'text-halo-width': 1.6 } },
    { id: 'place-minor', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place',
      minzoom: 12,
      filter: ['match', ['get', 'class'], ['suburb', 'village', 'neighbourhood', 'quarter'], true, false],
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Regular'],
        'text-max-width': 7,
        'text-size': ['interpolate', ['linear'], ['zoom'], 12, 11, 16, 14],
      },
      paint: { 'text-color': LABEL, 'text-halo-color': CREAM, 'text-halo-width': 1.4 } },
  ],
};

// ---- Availability ring colours (halo behind each tennis ball) -------------
const AVAIL = '#00703c';  // has free slots (Wimbledon green)
const FULL = '#52267a';   // has data, none free (Wimbledon purple)
const NODATA = '#a8a29a'; // no availability data

function tennisBallImage() {
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 36 36'>" +
    "<circle cx='18' cy='18' r='15' fill='#d7e24e' stroke='#b9c437' stroke-width='1.5'/>" +
    "<path d='M5 8 Q17 18 5 28' fill='none' stroke='#fbfdf0' stroke-width='2.4' stroke-linecap='round'/>" +
    "<path d='M31 8 Q19 18 31 28' fill='none' stroke='#fbfdf0' stroke-width='2.4' stroke-linecap='round'/>" +
    '</svg>';
  const img = new Image(36, 36);
  img.src = 'data:image/svg+xml;base64,' + btoa(svg);
  return img;
}

async function init() {
  const res = await fetch('data.json?_=' + Date.now());
  const data = await res.json();
  venues = data.venues;
  siteDate = data.date;

  document.getElementById('meta').textContent =
    `${venues.length} courts` +
    (data.date ? ` · ${data.date}` : '') +
    (data.updatedAt ? ` · updated ${new Date(data.updatedAt).toLocaleString('en-GB')}` : '');

  map = new maplibregl.Map({
    container: 'map',
    style: STYLE,
    center: [-0.1278, 51.5074],
    zoom: 10.5,
    attributionControl: { customAttribution: '© OpenStreetMap · OpenFreeMap' },
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

  map.on('load', () => {
    map.addSource('venues', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: venues.map((v) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [v.lon, v.lat] },
          properties: { slug: v.slug, state: v.availableCount > 0 ? 'avail' : v.hasData ? 'full' : 'nodata' },
        })),
      },
    });
    map.addLayer({
      id: 'venue-halo',
      type: 'circle',
      source: 'venues',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 7, 14, 13],
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': ['match', ['get', 'state'], 'avail', AVAIL, 'full', FULL, NODATA],
        'circle-stroke-width': 2.5,
      },
    });

    const addBalls = () => {
      map.addLayer({
        id: 'venue-dots',
        type: 'symbol',
        source: 'venues',
        layout: {
          'icon-image': 'tennis-ball',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.32, 14, 0.6],
          'icon-allow-overlap': true,
        },
      });
      map.on('click', 'venue-dots', (e) => {
        const v = venues.find((x) => x.slug === e.features[0].properties.slug);
        if (v) openModal(v);
      });
      map.on('mouseenter', 'venue-dots', () => (map.getCanvas().style.cursor = 'pointer'));
      map.on('mouseleave', 'venue-dots', () => (map.getCanvas().style.cursor = ''));
    };
    const img = tennisBallImage();
    img.onload = () => { if (!map.hasImage('tennis-ball')) map.addImage('tennis-ball', img); addBalls(); };
  });

  qEl.addEventListener('input', render);
  onlyAvailEl.addEventListener('change', render);
  document.getElementById('modalClose').addEventListener('click', closeModal);
  overlayEl.addEventListener('click', (e) => { if (e.target === overlayEl) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
  render();
}

// ---- Availability table modal ---------------------------------------------
function openModal(v) {
  document.getElementById('modalTitle').textContent = v.name;
  document.getElementById('modalSub').textContent =
    v.address + (siteDate ? ` · ${siteDate}` : '');

  const avail = v.slots.filter((s) => s.status === 'Available');
  const body = document.getElementById('modalBody');
  if (!v.hasData) {
    body.innerHTML = '<div class="modal-empty">No live availability data for this venue.</div>';
  } else if (!avail.length) {
    body.innerHTML = '<div class="modal-empty">No free slots on this date.</div>';
  } else {
    const rows = avail.map((s) =>
      `<tr><td>${s.court}</td><td>${s.start}–${s.end}</td><td>${s.cost ? `£${s.cost}` : '—'}</td></tr>`
    ).join('');
    body.innerHTML =
      `<table class="slots"><thead><tr><th>Court</th><th>Time</th><th>Price</th></tr></thead>` +
      `<tbody>${rows}</tbody></table>`;
  }

  document.getElementById('modalFoot').innerHTML =
    `<a href="${v.url}" target="_blank" rel="noopener">View venue on LTA ↗</a>`;
  overlayEl.classList.add('open');
}

function closeModal() {
  overlayEl.classList.remove('open');
}

function render() {
  const q = qEl.value.toLowerCase().trim();
  const onlyAvail = onlyAvailEl.checked;
  const filtered = venues.filter((v) => {
    if (onlyAvail && v.availableCount === 0) return false;
    if (!q) return true;
    return (v.name + ' ' + (v.postcode || '')).toLowerCase().includes(q);
  });

  listEl.innerHTML = '';
  for (const v of filtered) {
    const el = document.createElement('div');
    el.className = 'venue';
    const badge = v.availableCount > 0
      ? `<span class="badge avail">${v.availableCount} available</span>`
      : `<span class="badge none">${v.hasData ? 'none free' : 'no data'}</span>`;
    el.innerHTML = `<h3>${v.name}</h3><div class="addr">${v.address}</div>${badge}`;
    el.addEventListener('click', () => {
      if (map) map.flyTo({ center: [v.lon, v.lat], zoom: 15 });
      openModal(v);
    });
    listEl.appendChild(el);
  }
}

init().catch((e) => {
  listEl.innerHTML = `<p style="padding:12px;color:#c0392b">Failed to load data.json — run the build step first.<br>${e.message}</p>`;
});
