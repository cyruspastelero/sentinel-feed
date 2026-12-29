import type { Story } from '../types';
import { THREAT_INTEL_FEED_LIMIT } from '../config';
import { fetchRssFeed } from './rss';

const CROWDSTRIKE_FEED_URL = 'https://www.crowdstrike.com/en-us/blog/feed';

export async function fetchCrowdStrike(): Promise<Story[]> {
  return fetchRssFeed({
    sourceId: 'crowdstrike',
    url: CROWDSTRIKE_FEED_URL,
    limit: THREAT_INTEL_FEED_LIMIT,
  });
}
