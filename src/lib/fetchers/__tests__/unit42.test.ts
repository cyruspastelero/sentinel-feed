import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchUnit42 } from '../unit42';
import { THREAT_INTEL_FEED_LIMIT } from '../../config';

// Trimmed from the live feed, keeping the quirks this source actually has.
const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Unit 42</title>
    <item>
      <title>The Risk of Consumer-to-Corporate Re-Sent Emails</title>
      <link>https://unit42.paloaltonetworks.com/resent-email-phishing-bypass/</link>
      <pubDate>Thu, 03 Dec 2026 23:00:13 +0000</pubDate>
      <dc:creator><![CDATA[Roni Yehanov]]></dc:creator>
      <category><![CDATA[Malware]]></category>
      <category><![CDATA[Threat Research]]></category>
      <description><![CDATA[<p>Re-sent personal email can bypass secure email gateways.</p>
<p>The post <a href="https://unit42.paloaltonetworks.com/resent-email-phishing-bypass/">The Risk of Consumer-to-Corporate Re-Sent Emails</a> appeared first on <a href="https://unit42.paloaltonetworks.com">Unit 42</a>.</p>
]]></description>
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

describe('fetchUnit42', () => {
  it('drops the markup and the WordPress "appeared first on" footer', async () => {
    const mock = stubFetch(FEED);

    const stories = await fetchUnit42();

    expect(mock.mock.calls[0][0]).toBe('https://unit42.paloaltonetworks.com/feed/');
    expect(stories).toHaveLength(1);
    const [story] = stories;
    expect(story.id).toMatch(/^unit42-/);
    expect(story.source).toBe('unit42');
    expect(story.title).toBe('The Risk of Consumer-to-Corporate Re-Sent Emails');
    expect(story.url).toBe('https://unit42.paloaltonetworks.com/resent-email-phishing-bypass/');
    expect(story.publishedAt).toBe('2026-12-03T23:00:13.000Z');
    expect(story.author).toBe('Roni Yehanov');
    expect(story.tags).toEqual(['malware', 'threat research']);
    expect(story.description).toBe('Re-sent personal email can bypass secure email gateways.');
    expect(story.score).toBeNull();
  });

  it('keeps only the newest items when the feed is longer than the limit', async () => {
    stubFetch(feedWithItems(THREAT_INTEL_FEED_LIMIT + 5));

    const stories = await fetchUnit42();

    expect(stories).toHaveLength(THREAT_INTEL_FEED_LIMIT);
    expect(stories[0].title).toBe('Post 0');
  });

  it('returns no stories for a feed with no items', async () => {
    stubFetch('<rss version="2.0"><channel><title>Unit 42</title></channel></rss>');

    expect(await fetchUnit42()).toEqual([]);
  });

  it('returns no stories when the body is not a feed', async () => {
    stubFetch('<!DOCTYPE html><html><body><h1>503 Service Unavailable</h1></body></html>');

    expect(await fetchUnit42()).toEqual([]);
  });

  it('skips items that lack a title or a link', async () => {
    stubFetch(
      '<rss><channel><item><title>No link</title></item><item><link>https://example.com/x</link></item></channel></rss>'
    );

    expect(await fetchUnit42()).toEqual([]);
  });

  it('throws on an HTTP error so the source is reported as failed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: false, status: 403 }));

    await expect(fetchUnit42()).rejects.toThrow('RSS fetch unit42: 403');
  });
});
