import type { Story } from '../types';
import { THREAT_INTEL_FEED_LIMIT } from '../config';
import { fetchRssFeed } from './rss';

const UNIT42_FEED_URL = 'https://unit42.paloaltonetworks.com/feed/';

export async function fetchUnit42(): Promise<Story[]> {
  return fetchRssFeed({
    sourceId: 'unit42',
    url: UNIT42_FEED_URL,
    limit: THREAT_INTEL_FEED_LIMIT,
  });
}
