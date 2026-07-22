// Step 3: read data/venue-slugs.json and fetch ClubSpark availability for each
// slug on a given date, via the user's attached Chrome (Cloudflare workaround).
// Runs several venues concurrently (multiple Chrome tabs) for speed.
//
// Prereq: Chrome running with remote debugging (see src/clubspark.js header).
// Usage: node src/availability-all.js [YYYY-MM-DD] [--limit N] [--concurrency N]
import { readFile } from 'node:fs/promises';
import { connectToChrome, getAvailability } from './scrapers/clubspark-browser.js';
import { writeJson, writeCsv } from './output/writer.js';
import { config } from './config.js';

/** Run `worker` over `items` with at most `concurrency` in flight at once. */
async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let next = 0;
  const lanes = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) break;
      results[i] = await worker(items[i], i);
    }
  });
  await Promise.all(lanes);
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  const date =
    args.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a)) ?? new Date().toISOString().slice(0, 10);
  const numArg = (flag, def) => {
    const idx = args.indexOf(flag);
    return idx >= 0 ? Number(args[idx + 1]) : def;
  };
  const limit = numArg('--limit', Infinity);
  const concurrency = numArg('--concurrency', 5);

  const venues = JSON.parse(await readFile('data/venue-slugs.json', 'utf8'));
  const slugs = [...new Set(venues.map((v) => v.slug))].slice(0, limit);
  console.log(
    `Fetching availability for ${slugs.length} venues on ${date} (concurrency ${concurrency})...`
  );

  const { context, close } = await connectToChrome(config.cdpUrl);
  const all = [];
  const failures = [];
  let done = 0;

  try {
    await runPool(slugs, concurrency, async (slug) => {
      let rows = null;
      // One retry — the first hit on a venue tab sometimes trips Cloudflare.
      // Don't retry members-only venues; they'll never return availability.
      for (let attempt = 1; attempt <= 2 && rows === null; attempt++) {
        try {
          rows = await getAvailability(context, slug, date, { timeoutMs: 45000 });
        } catch (err) {
          const membersOnly = /requires login/.test(err.message);
          if (membersOnly || attempt === 2) {
            failures.push(slug);
            console.error(`  ${slug}: ${membersOnly ? 'members-only (skipped)' : 'FAILED — ' + err.message}`);
            break;
          }
        }
      }
      done++;
      if (rows) {
        all.push(...rows);
        console.log(`  [${done}/${slugs.length}] ${slug}: ${rows.length} slots`);
      }
    });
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
