import * as cheerio from 'cheerio';
import { fetchHtml } from '../http.js';
import { config } from '../config.js';

const SEARCH_PATH = '/play/find-a-tennis-court/';

/** Extract the numeric value after a label like "Address:" from a card. */
function readOption($card, label) {
  let value = '';
  $card.find('.lta-card-search-options').each((_, p) => {
    const text = cheerioText(p);
    if (text.startsWith(label)) value = text.slice(label.length).trim();
  });
  return value;
}

// Local helper so we don't re-load cheerio per element.
let $$ = null;
function cheerioText(el) {
  return $$(el).text().replace(/\s+/g, ' ').trim();
}

/** Parse a single results page into an array of venue objects. */
function parsePage(html) {
  const $ = cheerio.load(html);
  $$ = $;
  const courts = [];

  $('a[href*="VenueId="]').each((_, link) => {
    const href = $(link).attr('href') ?? '';
    const $card = $(link).closest('.lta-card');
    if (!$card.length) return;

    const venueId = href.match(/VenueId=([^&#]+)/)?.[1] ?? '';
    courts.push({
      venueId,
      name: $card.find('.lta-card-title').text().trim(),
      address: readOption($card, 'Address:'),
      distance: readOption($card, 'Distance:'),
      courts: readOption($card, 'Courts:'),
      url: href.startsWith('http') ? href : `${config.baseUrl}${href}`,
    });
  });

  return courts;
}

/** Read the highest page number from the pagination control. */
function lastPage(html) {
  const $ = cheerio.load(html);
  let max = 1;
  $('.lta-pagination a[href*="p="]').each((_, a) => {
    const n = Number($(a).attr('href').match(/[?&]p=(\d+)/)?.[1]);
    if (Number.isFinite(n) && n > max) max = n;
  });
  return max;
}

/**
 * Scrape the LTA tennis court venue directory across all result pages.
 * @returns {Promise<Array<object>>}
 */
export async function scrapeCourts() {
  const firstHtml = await fetchHtml(`${SEARCH_PATH}?p=1`);
  const detected = lastPage(firstHtml);
  const total = config.maxPages
    ? Math.min(config.maxPages, detected)
    : detected;

  const courts = [...parsePage(firstHtml)];
  console.log(`Page 1/${total} — ${courts.length} venues so far`);

  for (let p = 2; p <= total; p++) {
    const html = await fetchHtml(`${SEARCH_PATH}?p=${p}`);
    courts.push(...parsePage(html));
    console.log(`Page ${p}/${total} — ${courts.length} venues so far`);
  }

  return courts;
}
