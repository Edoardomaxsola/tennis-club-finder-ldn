# London Tennis Court Availability

Scrapes LTA tennis venues + their ClubSpark court availability, and serves a
map + list website showing where courts are and which slots are free.

## Setup

```bash
npm install
npx playwright install chromium
```

## One-off: build the venue list (slow, rarely changes)

```bash
npm run discover   # LTA directory -> data/venue-slugs.{json,csv}  (~18 min)
npm run geocode    # add lat/lon via postcodes.io -> data/venues-geo.json
```

## Refresh availability + view the site

ClubSpark is behind Cloudflare, so availability is fetched through your **own
Chrome**. Start it once with remote debugging (no admin needed):

```
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="C:\Users\LorenzoSola\chrome-cdp"
```

Then:

```bash
npm run availability -- 2026-07-25   # scrape all venues for a date
npm run build-site -- 2026-07-25     # merge into site/data.json
npm run serve                        # open http://localhost:8099
```

Or do the availability + build in one go on a timer:

```
powershell -File scripts/refresh.ps1 -Date 2026-07-25
```

Add that to **Windows Task Scheduler** (e.g. hourly) to keep the site fresh.
Chrome must be running for the availability step.

## Pieces

```
src/
  courts.js / index.js        LTA directory scraper
  scrapers/venue-detail.js    LTA venue -> ClubSpark slug
  scrapers/clubspark*.js      ClubSpark availability (via attached Chrome)
  discover.js                 LTA list + slug discovery
  geocode.js                  postcode -> lat/lon
  availability-all.js         batch availability for a date
  build-site.js               merge -> site/data.json
  serve.js                    static server for site/
site/                         the website (Leaflet map + list)
data/                         scraped data (gitignored)
scripts/refresh.ps1           timer-friendly refresh
```

## Notes / limits

- Availability only covers venues that use **ClubSpark** (~1 in 7 LTA venues).
  All geocoded venues still appear on the map; those without live data are
  marked "no data".
- The default LTA search is centred on Roehampton (20-mile radius ≈ Greater
  London).
- Personal use. Check LTA/ClubSpark terms before any public/commercial use.
