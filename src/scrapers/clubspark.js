import axios from 'axios';
import { config } from '../config.js';

const CLUBSPARK_BASE = 'https://clubspark.lta.org.uk';

const client = axios.create({
  baseURL: CLUBSPARK_BASE,
  headers: {
    'User-Agent': config.userAgent,
    Accept: 'application/json, text/plain, */*',
  },
  timeout: 20000,
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** minutes-from-midnight (e.g. 480) -> "08:00" */
function toClock(mins) {
  if (typeof mins !== 'number') return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Fetch the raw booking-session JSON for one ClubSpark venue on one date.
 * NOTE: ClubSpark is behind Cloudflare — keep REQUEST_DELAY_MS generous and
 * scrape few venues at a time or you will get 429 "Just a moment" challenges.
 *
 * @param {string} slug ClubSpark venue slug, e.g. "BethnalGreenGardens"
 * @param {string} date YYYY-MM-DD
 */
export async function getVenueSessions(slug, date) {
  const url = `/v0/VenueBooking/${slug}/GetVenueSessions?startDate=${date}&endDate=${date}`;
  const { data } = await client.get(url);
  await sleep(config.requestDelayMs);
  if (typeof data !== 'object' || !Array.isArray(data.Resources)) {
    throw new Error(`Unexpected response for ${slug} (possibly blocked by Cloudflare)`);
  }
  return data;
}

// ClubSpark session Category codes seen in the wild.
const CATEGORY_LABELS = {
  0: 'Available',
  8000: 'Closed',
};

/**
 * Flatten a GetVenueSessions response into one row per court time-slot.
 * @returns {Array<{slug,date,court,start,end,status,category,slotMins,capacity,costFrom}>}
 */
export function flattenSessions(raw, slug, date) {
  const rows = [];
  for (const resource of raw.Resources ?? []) {
    const court = resource.Name ?? resource.ID ?? '';
    for (const day of resource.Days ?? []) {
      for (const s of day.Sessions ?? []) {
        rows.push({
          slug,
          date,
          court,
          start: toClock(s.StartTime),
          end: toClock(s.EndTime),
          // Category 0 slots are bookable; their Name is just a GUID, so label
          // them "Available". Other categories carry a meaningful Name.
          status:
            s.Category === 0
              ? 'Available'
              : s.Name || CATEGORY_LABELS[s.Category] || String(s.Category ?? ''),
          category: s.Category ?? '',
          slotMins: s.Interval ? Math.round(s.Interval / 60) : '',
          capacity: s.Capacity ?? '',
          costFrom: s.CostFrom ?? '',
        });
      }
    }
  }
  return rows;
}

/** Convenience: fetch + flatten in one call. */
export async function getAvailability(slug, date) {
  const raw = await getVenueSessions(slug, date);
  return flattenSessions(raw, slug, date);
}
