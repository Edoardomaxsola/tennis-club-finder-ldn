// Merge geocoded venues + a day's availability into site/data.json.
// Usage: node src/build-site.js [YYYY-MM-DD]   (defaults to newest availability file)
import { readFile, readdir } from 'node:fs/promises';
import { writeJson } from './output/writer.js';

async function newestAvailabilityDate() {
  const files = (await readdir('data')).filter((f) =>
    /^availability-all-\d{4}-\d{2}-\d{2}\.json$/.test(f)
  );
  if (!files.length) return null;
  files.sort();
  return files[files.length - 1].slice('availability-all-'.length, -'.json'.length);
}

async function main() {
  const date = process.argv[2] ?? (await newestAvailabilityDate());
  const venues = JSON.parse(await readFile('data/venues-geo.json', 'utf8'));

  let slots = [];
  if (date) {
    try {
      slots = JSON.parse(await readFile(`data/availability-all-${date}.json`, 'utf8'));
    } catch {
      console.warn(`No availability file for ${date}; building venues only.`);
    }
  }

  // Group availability by slug.
  const bySlug = {};
  for (const s of slots) (bySlug[s.slug] ??= []).push(s);

  // One entry per unique slug (dedupe venues sharing a slug).
  const seen = new Set();
  const out = [];
  for (const v of venues) {
    if (!v.slug || seen.has(v.slug)) continue;
    seen.add(v.slug);
    const av = bySlug[v.slug] ?? [];
    const available = av.filter((r) => r.status === 'Available');
    out.push({
      slug: v.slug,
      name: v.name,
      address: v.address,
      postcode: v.postcode,
      lat: v.lat,
      lon: v.lon,
      url: v.url,
      hasData: av.length > 0,
      availableCount: available.length,
      totalSlots: av.length,
      slots: av.map((r) => ({
        court: r.court,
        start: r.start,
        end: r.end,
        status: r.status,
        cost: r.costFrom,
      })),
    });
  }

  await writeJson('site/data.json', {
    date: date ?? null,
    updatedAt: new Date().toISOString(),
    venues: out.filter((v) => v.lat != null),
  });
  console.log(
    `site/data.json: ${out.length} venues, ${out.filter((v) => v.hasData).length} with availability for ${date}`
  );
}

main().catch((err) => {
  console.error('Build failed:', err.message);
  process.exit(1);
});
