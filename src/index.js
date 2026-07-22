import { scrapeCourts } from './scrapers/courts.js';
import { writeJson, writeCsv } from './output/writer.js';

async function main() {
  const courts = await scrapeCourts();
  await writeJson('data/courts.json', courts);
  await writeCsv('data/courts.csv', courts);
  console.log(`\nDone. Scraped ${courts.length} venues -> data/courts.{json,csv}`);
}

main().catch((err) => {
  console.error('Scrape failed:', err.message);
  process.exit(1);
});
