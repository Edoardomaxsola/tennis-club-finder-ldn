import { fetchHtml } from '../http.js';

const SLUG_RE = /clubspark\.lta\.org\.uk\/([A-Za-z0-9_-]+)/g;

/** Extract unique ClubSpark slugs linked from a venue detail page's HTML. */
export function extractSlugs(html) {
  const slugs = new Set();
  let m;
  while ((m = SLUG_RE.exec(html)) !== null) {
    const slug = m[1];
    // Skip generic ClubSpark paths that aren't venue slugs.
    if (!/^(Search|Account|VenueRegistration|CoachingRegistration|v0|EventsV2)$/i.test(slug)) {
      slugs.add(slug);
    }
  }
  return [...slugs];
}

/**
 * For each LTA venue, fetch its detail page and attach any ClubSpark slugs.
 * @param {Array<{venueId,name,url}>} courts
 * @returns {Promise<Array<{venueId,name,url,slugs:string[]}>>}
 */
export async function discoverSlugs(courts) {
  const out = [];
  let i = 0;
  for (const court of courts) {
    i++;
    let slugs = [];
    try {
      const path = court.url.replace(/^https?:\/\/[^/]+/, '');
      const html = await fetchHtml(path);
      slugs = extractSlugs(html);
    } catch (err) {
      console.error(`  [${i}] ${court.name}: ${err.message}`);
    }
    if (slugs.length) {
      console.log(`  [${i}/${courts.length}] ${court.name} -> ${slugs.join(', ')}`);
    }
    out.push({ ...court, slugs });
  }
  return out;
}
