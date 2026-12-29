import type { Story } from '../types';
import { THREAT_INTEL_FEED_LIMIT } from '../config';
import { fetchRssFeed } from './rss';

const GROUP_IB_FEED_URL = 'https://www.group-ib.com/feed/blogfeed/';

export async function fetchGroupIb(): Promise<Story[]> {
  return fetchRssFeed({
    sourceId: 'group-ib',
    url: GROUP_IB_FEED_URL,
    limit: THREAT_INTEL_FEED_LIMIT,
  });
}
