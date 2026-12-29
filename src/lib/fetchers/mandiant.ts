import type { Story } from '../types';
import { THREAT_INTEL_FEED_LIMIT } from '../config';
import { fetchRssFeed } from './rss';

const MANDIANT_FEED_URL = 'https://feeds.feedburner.com/threatintelligence/pvexyqv7v0v';

export async function fetchMandiant(): Promise<Story[]> {
  return fetchRssFeed({
    sourceId: 'mandiant',
    url: MANDIANT_FEED_URL,
    limit: THREAT_INTEL_FEED_LIMIT,
  });
}
