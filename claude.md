# Tennis Court Scraper (LTA + ClubSpark)

Node.js (ES modules) scraper with two parts:
1. **LTA directory** — the "Find a Tennis Court" venue list
   (https://www.lta.org.uk/play/find-a-tennis-court/). Static HTML, easy.
2. **ClubSpark availability** — per-venue court booking slots from
   clubspark.lta.org.uk. Behind Cloudflare Turnstile, so it drives a real
   browser via Playwright.

All output goes to CSV/JSON in `data/`.

## Stack
- Node >= 18 (tested on v24), `"type": "module"`
- `axios` — HTTP requests (LTA)
- `cheerio` — HTML parsing (LTA)
- `playwright` + `playwright-extra` + `puppeteer-extra-plugin-stealth` — ClubSpark
- `dotenv` — configuration via `.env`

## How it works
The LTA results page is **server-side rendered**: each venue is an
`.lta-card` block, and results are paginated via `?p=N` (~108 pages, ~1079
venues in the default search). The scraper:
1. Fetches page 1, reads the pagination control to detect the last page.
2. Loops through every page with a politeness delay between requests.
3. Parses each `.lta-card` for name, address, distance, courts, and venue URL.
4. Writes `data/courts.json` and `data/courts.csv`.

The LTA directory lists **venues only**. Bookable slots come from ClubSpark
(part 2).

## ClubSpark availability (Cloudflare workaround)
ClubSpark's booking API `/v0/VenueBooking/<slug>/GetVenueSessions?startDate=&endDate=`
returns clean JSON, but the site is protected by **Cloudflare Turnstile**.
Plain HTTP (axios) and even Playwright's own Chromium get blocked / loop the
challenge. The working method (no admin needed) is to **attach to the user's
real Chrome over CDP**:

1. Launch Chrome with remote debugging (separate profile so it can coexist):
   `chrome.exe --remote-debugging-port=9222 --user-data-dir="C:\Users\LorenzoSola\chrome-cdp"`
2. `connectToChrome()` (`chromium.connectOverCDP`) reuses that trusted session.
3. Open the venue's BookByDate page; capture the GetVenueSessions network
   response; flatten it. Cloudflare passes because it's a genuine browser.

Session `Category` codes: `0` = Available, `8000` = Closed. Times are minutes
from midnight; `Interval` is seconds (900 = 15-min slots).

## LTA venue -> ClubSpark slug mapping
The ClubSpark API needs a *slug* (e.g. `PalewellCommon`), not the LTA venueId.
Each LTA venue **detail page** links to `clubspark.lta.org.uk/<slug>` when the
venue uses ClubSpark, so `discoverSlugs()` fetches every detail page and
extracts the slug(s). ~1 in 7 Roehampton-area venues use ClubSpark.

## End-to-end pipeline (3 steps)
1. `node src/discover.js` — scrape LTA list + fetch each detail page ->
   `data/venue-slugs.json/.csv` (one row per venue+slug). ~1079 pages, slow.
2. Start Chrome with remote debugging (see below).
3. `node src/availability-all.js [YYYY-MM-DD] [--limit N]` — loop slugs through
   attached Chrome -> `data/availability-all-<date>.json/.csv`.

## Project structure
```
src/
  config.js                    env config (BASE_URL, MAX_PAGES, delay, UA, CDP_URL)
  http.js                      axios client + delay -> fetchHtml(url)   [LTA]
  scrapers/courts.js           scrapeCourts() -> venue list             [LTA]
  scrapers/venue-detail.js     discoverSlugs()/extractSlugs() LTA->slug [LTA]
  scrapers/clubspark.js        flattenSessions() + pure helpers; also a
                               plain-HTTP fetch (usually Cloudflare-blocked)
  scrapers/clubspark-browser.js connectToChrome() / launchBrowser() /
                               getAvailability(ctx,slug,date,{timeoutMs}) [ClubSpark]
  output/writer.js             writeJson / writeCsv
  index.js                     LTA-only entry -> data/courts.{json,csv}
  discover.js                  step 1+2 -> data/venue-slugs.*
  clubspark.js                 single-venue CLI -> data/availability-<slug>-<date>.*
  availability-all.js          step 3 batch -> data/availability-all-<date>.*
data/                          scraped output (gitignored)
```

## Output fields
- LTA courts: `venueId, name, address, distance, courts, url`
- venue-slugs: `slug, name, venueId, address, url`
- ClubSpark availability: `slug, date, court, start, end, status, category, slotMins, capacity, costFrom`
  - `status`: Available / Closed / (booking name). `costFrom` is £ per slot.

## Commands
- `npm install` then `npx playwright install chromium`
- LTA only: `npm start` (or `MAX_PAGES=2 npm start` to test)
- Discover slugs: `npm run discover` (MAX_PAGES=2 to test)
- Start Chrome (user, no admin):
  `chrome.exe --remote-debugging-port=9222 --user-data-dir="C:\Users\LorenzoSola\chrome-cdp"`
- Batch availability: `npm run availability -- 2026-07-25 --limit 20`
- Single venue: `node src/clubspark.js <slug> [YYYY-MM-DD]`
  - `--launch` fallback uses our own browser (usually Cloudflare-blocked)

## Conventions
- LTA CSS selectors live in `src/scrapers/courts.js`.
- ClubSpark data shape / Cloudflare handling lives in `src/scrapers/clubspark*.js`.
- Respect `REQUEST_DELAY_MS`; don't hammer either site.
- Never commit `.env`, `data/*`, or the browser profiles (see `.gitignore`).
- Still open: **auto-discovery of ClubSpark slugs** — the venue-search uses an
  undocumented JS API (`unified-search-api`); not yet solved. For now slugs are
  supplied manually.
