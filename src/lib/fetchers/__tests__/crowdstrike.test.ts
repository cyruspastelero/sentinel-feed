import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchCrowdStrike } from '../crowdstrike';
import { THREAT_INTEL_FEED_LIMIT } from '../../config';

// Trimmed from the live feed, keeping the quirks this source actually has.
const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>CrowdStrike</title>
    <item>
      <title>Falcon Exposure Management Introduces Compensating Control Awareness</title>
      <link>https://www.crowdstrike.com/en-us/blog/falcon-exposure-management-compensating-control-awareness/</link>
      <pubDate>Dec 04, 2026 00:00:00-0600</pubDate>
      <dc:creator>Bernard Beirne - Rona Kedmi</dc:creator>
      <category>Exposure Management</category>
    </item>
  </channel>
</rss>`;

function feedWithItems(count: number): string {
  const items = Array.from(
    { length: count },
    (_, i) =>
      `<item><title>Post ${i}</title><link>https://example.com/post-${i}</link></item>`
  ).join('');
  return `<rss version="2.0"><channel>${items}</channel></rss>`;
}

function stubFetch(body: string): ReturnType<typeof vi.fn> {
  const mock = vi.fn().mockResolvedValueOnce({ ok: true, text: async () => body });
  vi.stubGlobal('fetch', mock);
  return mock;
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('fetchCrowdStrike', () => {
  it('parses the non-RFC pubDate and leaves the missing description null', async () => {
    const mock = stubFetch(FEED);

    const stories = await fetchCrowdStrike();

    expect(mock.mock.calls[0][0]).toBe('https://www.crowdstrike.com/en-us/blog/feed');
    expect(stories).toHaveLength(1);
    const [story] = stories;
    expect(story.id).toMatch(/^crowdstrike-/);
    expect(story.source).toBe('crowdstrike');
    expect(story.title).toBe('Falcon Exposure Management Introduces Compensating Control Awareness');
    expect(story.url).toBe('https://www.crowdstrike.com/en-us/blog/falcon-exposure-management-compensating-control-awareness/');
    expect(story.publishedAt).toBe('2026-12-04T06:00:00.000Z');
    expect(story.author).toBe('Bernard Beirne - Rona Kedmi');
    expect(story.tags).toEqual(['exposure management']);
    expect(story.description).toBeNull();
    expect(story.score).toBeNull();
  });

  it('keeps only the newest items when the feed is longer than the limit', async () => {
    stubFetch(feedWithItems(THREAT_INTEL_FEED_LIMIT + 5));

    const stories = await fetchCrowdStrike();

    expect(stories).toHaveLength(THREAT_INTEL_FEED_LIMIT);
    expect(stories[0].title).toBe('Post 0');
  });

  it('returns no stories for a feed with no items', async () => {
    stubFetch('<rss version="2.0"><channel><title>CrowdStrike</title></channel></rss>');

    expect(await fetchCrowdStrike()).toEqual([]);
  });

  it('returns no stories when the body is not a feed', async () => {
    stubFetch('<!DOCTYPE html><html><body><h1>503 Service Unavailable</h1></body></html>');

    expect(await fetchCrowdStrike()).toEqual([]);
  });

  it('skips items that lack a title or a link', async () => {
    stubFetch(
      '<rss><channel><item><title>No link</title></item><item><link>https://example.com/x</link></item></channel></rss>'
    );

    expect(await fetchCrowdStrike()).toEqual([]);
  });

  it('throws on an HTTP error so the source is reported as failed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: false, status: 403 }));

    await expect(fetchCrowdStrike()).rejects.toThrow('RSS fetch crowdstrike: 403');
  });
});
