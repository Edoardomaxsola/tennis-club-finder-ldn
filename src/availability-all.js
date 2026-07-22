// Step 3: read data/venue-slugs.json and fetch ClubSpark availability for each
// slug on a given date, via the user's attached Chrome (Cloudflare workaround).
//
// Prereq: Chrome running with remote debugging (see src/clubspark.js header).
// Usage: node src/availability-all.js [YYYY-MM-DD] [--limit N]
import { readFile } from 'node:fs/promises';
import { connectToChrome, getAvailability } from './scrapers/clubspark-browser.js';
import { writeJson, writeCsv } from './output/writer.js';
import { config } from './config.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const args = process.argv.slice(2);
  const date = args.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a)) ?? new Date().toISOString().slice(0, 10);
  const limitArg = args.indexOf('--limit');
  const limit = limitArg >= 0 ? Number(args[limitArg + 1]) : Infinity;

  const venues = JSON.parse(await readFile('data/venue-slugs.json', 'utf8'));
  const slugs = [...new Set(venues.map((v) => v.slug))].slice(0, limit);
  console.log(`Fetching availability for ${slugs.length} venues on ${date}...`);

  const { context, close } = await connectToChrome(config.cdpUrl);
  const all = [];
  const failures = [];
  try {
    let i = 0;
    for (const slug of slugs) {
      i++;
      let rows = null;
      // One retry — the first hit on a venue tab sometimes trips Cloudflare.
      for (let attempt = 1; attempt <= 2 && rows === null; attempt++) {
        try {
          rows = await getAvailability(context, slug, date);
        } catch (err) {
          if (attempt === 2) {
            failures.push(slug);
            console.error(`  [${i}/${slugs.length}] ${slug}: FAILED — ${err.message}`);
          } else {
            await sleep(2000);
          }
        }
      }
      if (rows) {
        all.push(...rows);
        console.log(`  [${i}/${slugs.length}] ${slug}: ${rows.length} slots`);
      }
      await sleep(config.requestDelayMs);
    }
  } finally {
    await close();
  }

  await writeJson(`data/availability-all-${date}.json`, all);
  await writeCsv(`data/availability-all-${date}.csv`, all);
  console.log(
    `\nDone. ${all.length} slots across ${slugs.length - failures.length} venues ` +
      `-> data/availability-all-${date}.{json,csv}` +
      (failures.length ? `\n${failures.length} failed: ${failures.join(', ')}` : '')
  );
}

main().catch((err) => {
  console.error('Failed:', err.message);
  process.exit(1);
});
