// Geocode venues by extracting the UK postcode from each address and looking
// it up via postcodes.io (free, no API key). Input: data/venue-slugs.json.
// Output: data/venues-geo.json  (adds { postcode, lat, lon }).
import { readFile } from 'node:fs/promises';
import axios from 'axios';
import { writeJson } from './output/writer.js';

const POSTCODE_RE = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i;

function extractPostcode(address = '') {
  const m = address.match(POSTCODE_RE);
  return m ? m[1].toUpperCase().replace(/\s+/g, ' ') : null;
}

async function bulkLookup(postcodes) {
  const coords = {};
  // postcodes.io bulk endpoint accepts up to 100 per request.
  for (let i = 0; i < postcodes.length; i += 100) {
    const batch = postcodes.slice(i, i + 100);
    const { data } = await axios.post('https://api.postcodes.io/postcodes', {
      postcodes: batch,
    });
    for (const r of data.result ?? []) {
      if (r.result) coords[r.query.toUpperCase()] = { lat: r.result.latitude, lon: r.result.longitude };
    }
  }
  return coords;
}

async function main() {
  const venues = JSON.parse(await readFile('data/venue-slugs.json', 'utf8'));
  const postcodes = [
    ...new Set(venues.map((v) => extractPostcode(v.address)).filter(Boolean)),
  ];
  console.log(`Geocoding ${postcodes.length} unique postcodes...`);

  const coords = await bulkLookup(postcodes);

  const out = venues.map((v) => {
    const pc = extractPostcode(v.address);
    const c = pc ? coords[pc] : null;
    return { ...v, postcode: pc, lat: c?.lat ?? null, lon: c?.lon ?? null };
  });

  const located = out.filter((v) => v.lat != null).length;
  await writeJson('data/venues-geo.json', out);
  console.log(`Located ${located}/${out.length} venues -> data/venues-geo.json`);
}

main().catch((err) => {
  console.error('Geocode failed:', err.message);
  process.exit(1);
});
