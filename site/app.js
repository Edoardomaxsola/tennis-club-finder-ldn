/* global L */
let venues = [];
let markers = {};
let map;

const listEl = document.getElementById('list');
const qEl = document.getElementById('q');
const onlyAvailEl = document.getElementById('onlyAvail');

async function init() {
  const res = await fetch('data.json?_=' + Date.now());
  const data = await res.json();
  venues = data.venues;

  document.getElementById('meta').textContent =
    `${venues.length} courts` +
    (data.date ? ` · ${data.date}` : '') +
    (data.updatedAt ? ` · updated ${new Date(data.updatedAt).toLocaleString('en-GB')}` : '');

  map = L.map('map').setView([51.5074, -0.1278], 11);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(map);

  for (const v of venues) {
    const color = v.availableCount > 0 ? '#0b6b3a' : v.hasData ? '#c0392b' : '#999';
    const marker = L.circleMarker([v.lat, v.lon], {
      radius: 7, color, fillColor: color, fillOpacity: 0.8, weight: 1,
    }).addTo(map);
    marker.bindPopup(popupHtml(v));
    markers[v.slug] = marker;
  }

  qEl.addEventListener('input', render);
  onlyAvailEl.addEventListener('change', render);
  render();
}

function popupHtml(v) {
  const avail = v.slots.filter((s) => s.status === 'Available');
  const lines = avail.slice(0, 8).map((s) =>
    `<div>${s.court}: ${s.start}–${s.end}${s.cost ? ` · £${s.cost}` : ''}</div>`
  ).join('');
  return `<strong>${v.name}</strong><br><small>${v.address}</small><br>` +
    (v.hasData
      ? `<b>${avail.length}</b> available slot(s)<br>${lines}`
      : '<em>No live availability</em>') +
    `<br><a href="${v.url}" target="_blank">LTA page</a>`;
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
    const avail = v.slots.filter((s) => s.status === 'Available');
    el.innerHTML =
      `<h3>${v.name}</h3><div class="addr">${v.address}</div>${badge}` +
      `<div class="slots">${avail.map((s) =>
        `<div>${s.court}: ${s.start}–${s.end}${s.cost ? ` · £${s.cost}` : ''}</div>`).join('')}</div>`;
    el.addEventListener('click', () => {
      el.classList.toggle('open');
      map.setView([v.lat, v.lon], 15);
      markers[v.slug].openPopup();
    });
    listEl.appendChild(el);
  }
}

init().catch((e) => {
  listEl.innerHTML = `<p style="padding:12px;color:#c0392b">Failed to load data.json — run the build step first.<br>${e.message}</p>`;
});
