export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? 'https://sentinel-feed.pastelero.ph';

// Values that would otherwise be magic numbers scattered across the SVG and
// fetch code. Colors here are duplicated in globals.css because the radar needs
// them in JS to color dots inline; keep the two in sync.

/** Fallback for a topic with no color of its own. Matches --info. */
export const DEFAULT_TOPIC_COLOR = '#94a3b8';

/** Critical alerts. Same hex as the security topic and --danger, deliberately. */
export const CRITICAL_COLOR = '#f87171';
export const CRITICAL_COLOR_LIGHT = '#fca5a5';

/** Sweep line, crosshair, active tab. Matches --success. */
export const ACCENT_GREEN = '#34d399';

/** Per-request budget for every outbound fetcher call, via AbortSignal.timeout. */
export const FETCHER_TIMEOUT_MS = 10_000;

/** Stored length of an RSS description. It only feeds the story tooltip and the
 *  enrichment prompt, so a couple of sentences is enough. */
export const RSS_DESCRIPTION_MAX_LENGTH = 200;

/** Items taken per cycle from each threat-intelligence blog. They post a few
 *  times a week, so anything deeper in the feed is already stored or is stale
 *  (Group-IB serves its whole archive, 370+ items). */
export const THREAT_INTEL_FEED_LIMIT = 10;

/** Newest CISA KEV entries read per cycle. Above the size of a normal batch, and
 *  the retention filter drops the ones that are too old. */
export const CISA_KEV_LIMIT = 30;

/** Largest response body a fetcher reads. The CISA catalog is about 2 MB. */
export const MAX_FEED_BYTES = 10 * 1024 * 1024;

/** Client poll interval. Matches the s-maxage on the read routes, so most polls
 *  are served by the CDN rather than the origin. */
export const REFRESH_INTERVAL_MS = 60_000;

/** Budget for one enrichment call, retries included. Fetching takes up to 20s
 *  (Hacker News makes two rounds), so this has to leave time to write the blob
 *  before the cron's 60s limit. */
export const ENRICHMENT_TIMEOUT_MS = 30_000;

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

/** Ceiling on how many stored-but-unenriched stories one cron run retries, so a
 *  model outage is repaired over a few cycles rather than in one large call. */
export const ENRICHMENT_RETRY_LIMIT = 50;

/** Days of blobs a rolling window of up to 24h needs. Blobs are keyed by UTC
 *  day, so "the last 24 hours" always straddles two of them; reading only
 *  today's left the feed nearly empty just after 00:00 UTC. */
export const ROLLING_DAY_BLOBS = 2;

/** How far back cleanup keeps daily blobs, and the ceiling on ?days=. */
export const RETENTION_DAYS = 7;

export const API = {
  stories: (days: number) => `/api/stories?days=${days}`,
  sources: '/api/sources',
} as const;

/** CORS + edge-cache headers shared by the public read-only GET routes. */
export const PUBLIC_GET_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET',
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
} as const;

/**
 * True when every query param is in `allowed`. The CDN caches on the full URL,
 * so rejecting unrecognized params stops an attacker from forcing an unbounded
 * stream of cache-miss origin invocations with `?x=1`, `?x=2`, ...
 */
export function hasOnlyAllowedParams(
  searchParams: URLSearchParams,
  allowed: readonly string[]
): boolean {
  const allowedSet = new Set(allowed);
  for (const key of searchParams.keys()) {
    if (!allowedSet.has(key)) return false;
  }
  return true;
}

/** Mac App Store listing for the Sentinel Bar companion app. */
export const APP_STORE_URL =
  'https://apps.apple.com/app/sentinel-feed/id6761529644?mt=12';
