// CLI: fetch court availability for one ClubSpark venue on one date.
//
// Recommended (reliable) — attach to your own Chrome:
//   1. Close Chrome, then start it with remote debugging:
//      & "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="C:\Users\LorenzoSola\chrome-cdp"
//   2. In that Chrome, visit https://clubspark.lta.org.uk once (solve any
//      Cloudflare check — as a real browser it will pass).
//   3. Run: node src/clubspark.js <slug> [YYYY-MM-DD]
//
// Fallback (may hit Cloudflare loops): add --launch to use our own browser.
import {
  connectToChrome,
  launchBrowser,
  getAvailability,
} from './scrapers/clubspark-browser.js';
import { writeJson, writeCsv } from './output/writer.js';

async function main() {
  const args = process.argv.slice(2);
  const slug = args.find((a) => !a.startsWith('-'));
  const date =
    args.filter((a) => !a.startsWith('-'))[1] ??
    new Date().toISOString().slice(0, 10);
  const useLaunch = args.includes('--launch');
  const cdpUrl = process.env.CDP_URL || 'http://localhost:9222';

  if (!slug) {
    console.error('Usage: node src/clubspark.js <venueSlug> [YYYY-MM-DD] [--launch]');
    process.exit(1);
  }

  const { context, close } = useLaunch
    ? await launchBrowser({ headless: false })
    : await connectToChrome(cdpUrl);

  try {
    const rows = await getAvailability(context, slug, date, { timeoutMs: 90000 });
    await writeJson(`data/availability-${slug}-${date}.json`, rows);
    await writeCsv(`data/availability-${slug}-${date}.csv`, rows);
    console.log(
      `${slug} ${date}: ${rows.length} slots -> data/availability-${slug}-${date}.{json,csv}`
    );
  } finally {
    await close();
  }
}

main().catch((err) => {
  console.error('Failed:', err.message);
  if (/ECONNREFUSED|connect/i.test(err.message)) {
    console.error(
      '\nCould not reach Chrome on the debugging port. Start Chrome with:\n' +
        '  & "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --remote-debugging-port=9222 --user-data-dir="C:\\Users\\LorenzoSola\\chrome-cdp"'
    );
  }
  process.exit(1);
});
