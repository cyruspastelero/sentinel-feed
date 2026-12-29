import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchMandiant } from '../mandiant';
import { THREAT_INTEL_FEED_LIMIT } from '../../config';

// Trimmed from the live feed, keeping the quirks this source actually has.
const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Mandiant</title>
    <item>
      <title>ARMORY CASTLE Exploits vSphere</title>
      <link>https://cloud.google.com/blog/topics/threat-intelligence/armory-castle-exploits-vsphere/</link>
      <pubDate>Thu, 19 Nov 2026 14:00:00 +0000</pubDate>
      <description>&lt;div class="block-paragraph_advanced"&gt;&lt;p&gt;&lt;span style="vertical-align: baseline;"&gt;Written by: Jayson Frost&lt;/span&gt;&lt;/p&gt;
&lt;hr/&gt;
&lt;h3&gt;Introduction&lt;/h3&gt;&lt;p&gt;The actor moved from the hypervisor to guest machines.&lt;/p&gt;&lt;/div&gt;</description>
      <category>Threat Intelligence</category>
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

describe('fetchMandiant', () => {
  it('stores the full-article HTML body as plain text', async () => {
    const mock = stubFetch(FEED);

    const stories = await fetchMandiant();

    expect(mock.mock.calls[0][0]).toBe('https://feeds.feedburner.com/threatintelligence/pvexyqv7v0v');
    expect(stories).toHaveLength(1);
    const [story] = stories;
    expect(story.id).toMatch(/^mandiant-/);
    expect(story.source).toBe('mandiant');
    expect(story.title).toBe('ARMORY CASTLE Exploits vSphere');
    expect(story.url).toBe('https://cloud.google.com/blog/topics/threat-intelligence/armory-castle-exploits-vsphere/');
    expect(story.publishedAt).toBe('2026-11-19T14:00:00.000Z');
    expect(story.author).toBeNull();
    expect(story.tags).toEqual(['threat intelligence']);
    expect(story.description).toBe('Written by: Jayson Frost Introduction The actor moved from the hypervisor to guest machines.');
    expect(story.score).toBeNull();
  });

  it('keeps only the newest items when the feed is longer than the limit', async () => {
    stubFetch(feedWithItems(THREAT_INTEL_FEED_LIMIT + 5));

    const stories = await fetchMandiant();

    expect(stories).toHaveLength(THREAT_INTEL_FEED_LIMIT);
    expect(stories[0].title).toBe('Post 0');
  });

  it('returns no stories for a feed with no items', async () => {
    stubFetch('<rss version="2.0"><channel><title>Mandiant</title></channel></rss>');

    expect(await fetchMandiant()).toEqual([]);
  });

  it('returns no stories when the body is not a feed', async () => {
    stubFetch('<!DOCTYPE html><html><body><h1>503 Service Unavailable</h1></body></html>');

    expect(await fetchMandiant()).toEqual([]);
  });

  it('skips items that lack a title or a link', async () => {
    stubFetch(
      '<rss><channel><item><title>No link</title></item><item><link>https://example.com/x</link></item></channel></rss>'
    );

    expect(await fetchMandiant()).toEqual([]);
  });

  it('throws on an HTTP error so the source is reported as failed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: false, status: 403 }));

    await expect(fetchMandiant()).rejects.toThrow('RSS fetch mandiant: 403');
  });
});
