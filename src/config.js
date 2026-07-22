import 'dotenv/config';

export const config = {
  baseUrl: process.env.BASE_URL || 'https://www.lta.org.uk',
  requestDelayMs: Number(process.env.REQUEST_DELAY_MS ?? 1000),
  userAgent: process.env.USER_AGENT || 'tennis-court-scraper/0.1',
  maxPages: process.env.MAX_PAGES ? Number(process.env.MAX_PAGES) : null,
  cdpUrl: process.env.CDP_URL || 'http://localhost:9222',
};
