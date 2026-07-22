// Step 1+2: scrape the LTA directory, then find each venue's ClubSpark slug.
// Output: data/venue-slugs.json / .csv (one row per venue+slug).
// Usage: node src/discover.js   (respects MAX_PAGES for testing)
import { scrapeCourts } from './scrapers/courts.js';
import { discoverSlugs } from './scrapers/venue-detail.js';
import { writeJson, writeCsv } from './output/writer.js';

async function main() {
  console.log('Scraping LTA venue directory...');
  const courts = await scrapeCourts();
  console.log(`\nFetching detail pages for ${courts.length} venues to find ClubSpark slugs...`);

  const venues = await discoverSlugs(courts);
  const withSlugs = venues.filter((v) => v.slugs.length);

  // Flatten to one row per (venue, slug) for the availability step.
  const rows = withSlugs.flatMap((v) =>
    v.slugs.map((slug) => ({
      slug,
      name: v.name,
      venueId: v.venueId,
      address: v.address,
      url: v.url,
    }))
  );

  await writeJson('data/venue-slugs.json', rows);
  await writeCsv('data/venue-slugs.csv', rows);
  console.log(
    `\nDone. ${withSlugs.length}/${courts.length} venues use ClubSpark ` +
      `(${rows.length} slugs) -> data/venue-slugs.{json,csv}`
  );
}

main().catch((err) => {
  console.error('Discovery failed:', err.message);
  process.exit(1);
});
