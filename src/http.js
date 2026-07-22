import axios from 'axios';
import { config } from './config.js';

const client = axios.create({
  baseURL: config.baseUrl,
  headers: { 'User-Agent': config.userAgent },
  timeout: 30000,
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Fetch a URL's HTML, honoring the configured politeness delay.
 * Retries transient failures (timeouts, 5xx) a few times with backoff so a
 * single hiccup doesn't abort a long crawl.
 * @param {string} url absolute or relative to BASE_URL
 * @returns {Promise<string>} response body
 */
export async function fetchHtml(url, { retries = 3 } = {}) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const { data } = await client.get(url);
      await sleep(config.requestDelayMs);
      return data;
    } catch (err) {
      lastErr = err;
      const status = err.response?.status;
      const retryable = !status || status >= 500 || err.code === 'ECONNABORTED';
      if (!retryable || attempt === retries) break;
      await sleep(1000 * attempt);
    }
  }
  throw lastErr;
}
