import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchGroupIb } from '../group-ib';
import { THREAT_INTEL_FEED_LIMIT } from '../../config';

// Trimmed from the live feed, keeping the quirks this source actually has.
const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Group-IB</title>
    <item>
      <title>Patchwork Exposed: Revealing the Tradecraft and Operations</title>
      <link>https://www.group-ib.com/blog/patchwork-exposed/</link>
      <pubDate>Thu, 03 Dec 2026 12:35:29</pubDate>
      <description>Researchers uncovered two exposed workspaces attributed to Patchwork.</description>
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

describe('fetchGroupIb', () => {
  it('reads the zone-less pubDate as UTC and keeps the plain description', async () => {
    const mock = stubFetch(FEED);

    const stories = await fetchGroupIb();

    expect(mock.mock.calls[0][0]).toBe('https://www.group-ib.com/feed/blogfeed/');
    expect(stories).toHaveLength(1);
    const [story] = stories;
    expect(story.id).toMatch(/^group-ib-/);
    expect(story.source).toBe('group-ib');
    expect(story.title).toBe('Patchwork Exposed: Revealing the Tradecraft and Operations');
    expect(story.url).toBe('https://www.group-ib.com/blog/patchwork-exposed/');
    expect(story.publishedAt).toBe('2026-12-03T12:35:29.000Z');
    expect(story.author).toBeNull();
    expect(story.tags).toEqual([]);
    expect(story.description).toBe('Researchers uncovered two exposed workspaces attributed to Patchwork.');
    expect(story.score).toBeNull();
  });

  it('keeps only the newest items when the feed is longer than the limit', async () => {
    stubFetch(feedWithItems(THREAT_INTEL_FEED_LIMIT + 5));

    const stories = await fetchGroupIb();

    expect(stories).toHaveLength(THREAT_INTEL_FEED_LIMIT);
    expect(stories[0].title).toBe('Post 0');
  });

  it('returns no stories for a feed with no items', async () => {
    stubFetch('<rss version="2.0"><channel><title>Group-IB</title></channel></rss>');

    expect(await fetchGroupIb()).toEqual([]);
  });

  it('returns no stories when the body is not a feed', async () => {
    stubFetch('<!DOCTYPE html><html><body><h1>503 Service Unavailable</h1></body></html>');

    expect(await fetchGroupIb()).toEqual([]);
  });

  it('skips items that lack a title or a link', async () => {
    stubFetch(
      '<rss><channel><item><title>No link</title></item><item><link>https://example.com/x</link></item></channel></rss>'
    );

    expect(await fetchGroupIb()).toEqual([]);
  });

  it('throws on an HTTP error so the source is reported as failed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: false, status: 403 }));

    await expect(fetchGroupIb()).rejects.toThrow('RSS fetch group-ib: 403');
  });
});
