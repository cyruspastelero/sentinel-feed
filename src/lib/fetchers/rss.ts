import * as cheerio from 'cheerio';
import type { Story, SourceId } from '../types';
import { createStory } from './create-story';
import { fetchCapped } from './fetch-capped';
import { FETCHER_TIMEOUT_MS, RSS_DESCRIPTION_MAX_LENGTH } from '../config';

interface RssParseOptions {
  readonly sourceId: SourceId;
  readonly url: string;
  readonly limit?: number;
}

export async function fetchRssFeed({
  sourceId,
  url,
  limit = 25,
}: RssParseOptions): Promise<Story[]> {
  const res = await fetchCapped(url, {
    headers: {
      Accept: 'application/rss+xml, application/xml, text/xml',
      'User-Agent': 'SentinelFeed/1.0',
    },
    signal: AbortSignal.timeout(FETCHER_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`RSS fetch ${sourceId}: ${res.status}`);
  }

  const xml = await res.text();
  return parseRss(xml, sourceId, limit);
}

function parseRss(
  xml: string,
  sourceId: SourceId,
  limit: number
): Story[] {
  const $ = cheerio.load(xml, { xml: true });
  const stories: Story[] = [];

  // RSS 2.0 nests entries under <item>, Atom under <entry>. Feeds never mix the two,
  // so whichever selector matches first wins.
  const items = $('item').length > 0 ? $('item') : $('entry');

  items.each((i, el) => {
    if (i >= limit) return false;

    const $el = $(el);

    const title = decodeEntities($el.find('title').first().text()).trim();
    const link =
      $el.find('link').first().text().trim() ||
      $el.find('link').first().attr('href') ||
      '';
    const pubDate =
      $el.find('pubDate').text().trim() ||
      $el.find('dc\\:date').text().trim() ||
      $el.find('published').text().trim() ||
      '';
    const author =
      $el.find('dc\\:creator').text().trim() ||
      $el.find('author name').text().trim() ||
      '';
    const description =
      toPlainText($el.find('description').text()).slice(
        0,
        RSS_DESCRIPTION_MAX_LENGTH
      ) || null;

    // Collect categories/tags
    const tags: string[] = [];
    $el.find('category, dc\\:subject').each((_, cat) => {
      const tag = $(cat).text().trim().toLowerCase();
      if (tag && !tags.includes(tag)) tags.push(tag);
    });

    if (!title || !link) return;

    const publishedAt = pubDate ? safeDate(pubDate) : null;

    stories.push(createStory(sourceId, {
      id: `${sourceId}-${hashCode(link)}`,
      title,
      url: link,
      author: author || null,
      description,
      tags: tags.slice(0, 5),
      publishedAt,
    }));
  });

  return stories;
}

/** CrowdStrike puts HTML entities inside CDATA, so XML parsing leaves them in
 *  the title. Escaping "<" first keeps a title that mentions a tag intact. */
function decodeEntities(text: string): string {
  return cheerio.load(text.replace(/</g, '&lt;'), null, false).text();
}

const BLOCK_TAGS = 'p, div, br, hr, h1, h2, h3, h4, h5, h6, li, tr, blockquote, pre';

// WordPress feeds end every description with "The post <title> appeared first
// on <site>.", which would otherwise eat most of the length cap. Plain string
// search on purpose: the equivalent regex is quadratic on a hostile feed.
function dropWordpressFooter(text: string): string {
  const end = text.lastIndexOf(' appeared first on ');
  if (end === -1) return text;
  const start = text.lastIndexOf('The post ', end);
  return start === -1 ? text : text.slice(0, start).trimEnd();
}

/**
 * Feed descriptions are HTML more often than not (Mandiant ships the whole
 * article), and the cap has to count readable characters, not markup.
 */
function toPlainText(html: string): string {
  if (!html) return '';
  const $ = cheerio.load(html);
  $('script, style').remove();
  // Without this, "<p>One.</p><p>Two.</p>" reads back as "One.Two."
  $(BLOCK_TAGS).after(' ');
  return dropWordpressFooter($.root().text().replace(/\s+/g, ' ').trim());
}

const ENDS_WITH_TIME = /\d{1,2}:\d{2}(:\d{2})?(\.\d+)?$/;
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T/;

/**
 * JS reads a date-time with no zone as server local time, so the same feed
 * would store different instants on a laptop and on Vercel. Group-IB sends
 * "Thu, 03 Dec 2026 12:35:29"; treat such dates as UTC everywhere.
 */
function withExplicitZone(dateStr: string): string {
  if (!ENDS_WITH_TIME.test(dateStr)) return dateStr;
  return ISO_DATE_TIME.test(dateStr) ? `${dateStr}Z` : `${dateStr} UTC`;
}

function safeDate(dateStr: string): string | null {
  try {
    const d = new Date(withExplicitZone(dateStr));
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString();
  } catch {
    return null;
  }
}

function hashCode(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}
