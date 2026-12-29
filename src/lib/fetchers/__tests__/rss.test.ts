import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchRssFeed } from '../rss';
import { RSS_DESCRIPTION_MAX_LENGTH } from '../../config';

const RSS_SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Test Feed</title>
    <item>
      <title>First Article</title>
      <link>https://example.com/first</link>
      <pubDate>Wed, 02 Apr 2026 10:00:00 GMT</pubDate>
      <dc:creator>Alice</dc:creator>
      <description>A short description</description>
      <category>security</category>
      <category>web</category>
    </item>
    <item>
      <title>Second Article</title>
      <link>https://example.com/second</link>
      <pubDate>Wed, 02 Apr 2026 09:00:00 GMT</pubDate>
    </item>
    <item>
      <title></title>
      <link>https://example.com/no-title</link>
    </item>
    <item>
      <title>No Link</title>
      <link></link>
    </item>
  </channel>
</rss>`;

const ATOM_SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Atom Feed</title>
  <entry>
    <title>Atom Article</title>
    <link href="https://example.com/atom" />
    <published>2026-04-02T08:00:00Z</published>
    <author><name>Bob</name></author>
  </entry>
</feed>`;

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('fetchRssFeed', () => {
  it('parses RSS 2.0 items with all fields', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
      ok: true,
      text: async () => RSS_SAMPLE,
    }));

    const stories = await fetchRssFeed({
      sourceId: 'techmeme',
      url: 'https://example.com/feed.xml',
    });

    expect(stories).toHaveLength(2); // skips empty title + empty link
    expect(stories[0].title).toBe('First Article');
    expect(stories[0].url).toBe('https://example.com/first');
    expect(stories[0].source).toBe('techmeme');
    expect(stories[0].author).toBe('Alice');
    expect(stories[0].tags).toEqual(['security', 'web']);
    expect(stories[0].publishedAt).toBe('2026-04-02T10:00:00.000Z');
    expect(stories[0].description).toBe('A short description');

    expect(stories[1].title).toBe('Second Article');
    expect(stories[1].author).toBeNull();
    expect(stories[1].tags).toEqual([]);
  });

  it('decodes HTML entities in titles without treating them as markup', async () => {
    const xml = `<rss version="2.0"><channel>
      <item><title><![CDATA[Vendor&rsquo;s Report&trade; &amp; Notes]]></title><link>https://example.com/a</link></item>
      <item><title>When to use &lt;div&gt; in HTML</title><link>https://example.com/b</link></item>
    </channel></rss>`;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: true, text: async () => xml }));

    const stories = await fetchRssFeed({
      sourceId: 'crowdstrike',
      url: 'https://example.com/feed.xml',
    });

    expect(stories.map((s) => s.title)).toEqual([
      'Vendor\u2019s Report\u2122 & Notes',
      'When to use <div> in HTML',
    ]);
  });

  it('parses Atom feeds', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
      ok: true,
      text: async () => ATOM_SAMPLE,
    }));

    const stories = await fetchRssFeed({
      sourceId: 'infoq',
      url: 'https://example.com/atom.xml',
    });

    expect(stories).toHaveLength(1);
    expect(stories[0].title).toBe('Atom Article');
    expect(stories[0].url).toBe('https://example.com/atom');
    expect(stories[0].author).toBe('Bob');
    expect(stories[0].publishedAt).toBe('2026-04-02T08:00:00.000Z');
  });

  it('respects limit parameter', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
      ok: true,
      text: async () => RSS_SAMPLE,
    }));

    const stories = await fetchRssFeed({
      sourceId: 'techmeme',
      url: 'https://example.com/feed.xml',
      limit: 1,
    });

    expect(stories).toHaveLength(1);
  });

  it('throws on HTTP error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 503,
    }));

    await expect(
      fetchRssFeed({ sourceId: 'techmeme', url: 'https://example.com/feed.xml' })
    ).rejects.toThrow('RSS fetch techmeme: 503');
  });

  it('generates stable IDs from URL', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
      ok: true,
      text: async () => RSS_SAMPLE,
    }));

    const stories = await fetchRssFeed({
      sourceId: 'techmeme',
      url: 'https://example.com/feed.xml',
    });

    expect(stories[0].id).toMatch(/^techmeme-/);
    expect(stories[1].id).toMatch(/^techmeme-/);
    expect(stories[0].id).not.toBe(stories[1].id);
  });

  it('sets score to null for RSS sources', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
      ok: true,
      text: async () => RSS_SAMPLE,
    }));

    const stories = await fetchRssFeed({
      sourceId: 'infoq',
      url: 'https://example.com/feed.xml',
    });

    expect(stories[0].score).toBeNull();
  });

  describe('publication dates', () => {
    async function publishedAtFor(pubDate: string): Promise<string | null> {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
        ok: true,
        text: async () =>
          `<rss><channel><item><title>T</title><link>https://example.com/t</link><pubDate>${pubDate}</pubDate></item></channel></rss>`,
      }));
      const [story] = await fetchRssFeed({
        sourceId: 'techmeme',
        url: 'https://example.com/feed.xml',
      });
      return story.publishedAt;
    }

    it('parses the CrowdStrike format, month first with a numeric offset', async () => {
      expect(await publishedAtFor('Dec 04, 2026 00:00:00-0600')).toBe(
        '2026-12-04T06:00:00.000Z'
      );
    });

    it('reads a date with no timezone as UTC, not as the server local time', async () => {
      expect(await publishedAtFor('Thu, 03 Dec 2026 12:35:29')).toBe(
        '2026-12-03T12:35:29.000Z'
      );
    });

    it('reads an ISO date with no timezone as UTC too', async () => {
      expect(await publishedAtFor('2026-12-03T12:35:29')).toBe(
        '2026-12-03T12:35:29.000Z'
      );
    });

    it('returns null for a date it cannot parse', async () => {
      expect(await publishedAtFor('sometime last week')).toBeNull();
    });
  });

  describe('descriptions', () => {
    async function descriptionFor(descriptionXml: string): Promise<string | null> {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({
        ok: true,
        text: async () =>
          `<rss><channel><item><title>T</title><link>https://example.com/t</link>${descriptionXml}</item></channel></rss>`,
      }));
      const [story] = await fetchRssFeed({
        sourceId: 'techmeme',
        url: 'https://example.com/feed.xml',
      });
      return story.description;
    }

    it('strips tags from a CDATA description and collapses whitespace', async () => {
      expect(
        await descriptionFor(
          '<description><![CDATA[<p>First   line.</p>\n<p>Second <a href="https://example.com">line</a>.</p>]]></description>'
        )
      ).toBe('First line. Second line.');
    });

    it('strips tags from an entity-escaped description and decodes entities', async () => {
      expect(
        await descriptionFor(
          '<description>&lt;div&gt;&lt;p&gt;Tom &amp;amp; Jerry&lt;/p&gt;&lt;hr/&gt;&lt;h3&gt;Intro&lt;/h3&gt;&lt;/div&gt;</description>'
        )
      ).toBe('Tom & Jerry Intro');
    });

    it('never stores script or style contents', async () => {
      expect(
        await descriptionFor(
          '<description><![CDATA[<style>p{color:red}</style><script>alert(1)</script><p>Body</p>]]></description>'
        )
      ).toBe('Body');
    });

    it('drops the WordPress "appeared first on" footer', async () => {
      expect(
        await descriptionFor(
          '<description><![CDATA[<p>Summary.</p><p>The post <a href="https://example.com/t">T</a> appeared first on <a href="https://example.com">Example</a>.</p>]]></description>'
        )
      ).toBe('Summary.');
    });

    it('handles a hostile description of repeated footer openings in linear time', async () => {
      const text = 'The post '.repeat(22_000); // ~200 KB; took ~10s when quadratic
      const start = performance.now();
      const description = await descriptionFor(`<description>${text}</description>`);

      expect(description).toHaveLength(RSS_DESCRIPTION_MAX_LENGTH);
      expect(performance.now() - start).toBeLessThan(2_000);
    });

    it('cuts the plain text, not the markup, at the length cap', async () => {
      const text = 'word '.repeat(100);
      const description = await descriptionFor(
        `<description><![CDATA[<div class="a-very-long-wrapper-class-name"><p>${text}</p></div>]]></description>`
      );
      expect(description).toHaveLength(RSS_DESCRIPTION_MAX_LENGTH);
      expect(description?.startsWith('word word')).toBe(true);
    });

    it('leaves a plain-text description with a bare < untouched', async () => {
      expect(
        await descriptionFor('<description>Latency p99 &lt; 5 ms &amp; falling</description>')
      ).toBe('Latency p99 < 5 ms & falling');
    });

    it('is null when the description is missing or only markup', async () => {
      expect(await descriptionFor('')).toBeNull();
      expect(await descriptionFor('<description><![CDATA[<p> </p>]]></description>')).toBeNull();
    });
  });
});
