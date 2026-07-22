import { chromium as chromiumExtra } from 'playwright-extra';
import { chromium } from 'playwright';
import stealth from 'puppeteer-extra-plugin-stealth';
import { flattenSessions } from './clubspark.js';

chromiumExtra.use(stealth());

const CLUBSPARK_BASE = 'https://clubspark.lta.org.uk';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

// Persistent profile so the Cloudflare "cf_clearance" cookie survives between
// runs. Used only by the (fallback) self-launched mode.
const PROFILE_DIR = '.cs-profile';

/**
 * Attach to a real Chrome the user has started with remote debugging:
 *   chrome.exe --remote-debugging-port=9222 --user-data-dir="C:\\chrome-cdp"
 * Cloudflare treats this as a genuine browser, so Turnstile passes normally.
 *
 * @param {string} cdpUrl e.g. "http://localhost:9222"
 * @returns {Promise<{context: import('playwright').BrowserContext, close: () => Promise<void>}>}
 */
export async function connectToChrome(cdpUrl = 'http://localhost:9222') {
  const browser = await chromium.connectOverCDP(cdpUrl);
  // Reuse the real profile's default context (keeps cookies / trust).
  const context = browser.contexts()[0] ?? (await browser.newContext());
  // Detach without killing the user's Chrome.
  return { context, close: () => browser.close() };
}

/**
 * Fallback: launch our own persistent Chromium. Cloudflare Turnstile often
 * detects this and loops the challenge — prefer connectToChrome().
 */
export async function launchBrowser({ headless = false } = {}) {
  const context = await chromiumExtra.launchPersistentContext(PROFILE_DIR, {
    headless,
    userAgent: UA,
    locale: 'en-GB',
    viewport: { width: 1280, height: 900 },
  });
  return { context, close: () => context.close() };
}

/**
 * Fetch court availability for one venue on one date, capturing the
 * GetVenueSessions network response the booking page makes.
 *
 * @param {import('playwright').BrowserContext} context
 * @param {string} slug e.g. "BethnalGreenGardens"
 * @param {string} date YYYY-MM-DD
 */
export async function getAvailability(context, slug, date, { timeoutMs = 30000 } = {}) {
  const page = await context.newPage();
  try {
    const url = `${CLUBSPARK_BASE}/${slug}/Booking/BookByDate#?date=${date}`;
    const apiRe = /GetVenueSessions/;

    const responsePromise = page.waitForResponse(
      (r) => apiRe.test(r.url()) && r.status() === 200,
      { timeout: timeoutMs }
    );
    await page.goto(url, { waitUntil: 'commit', timeout: 60000 });

    const response = await responsePromise;
    const raw = await response.json();
    return flattenSessions(raw, slug, date);
  } finally {
    await page.close();
  }
}
