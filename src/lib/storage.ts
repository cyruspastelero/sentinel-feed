import {
  list,
  put,
  del,
  head,
  BlobNotFoundError,
  type ListBlobResult,
} from '@vercel/blob';
import type { Story, SourceHealth } from './types';
import { RETENTION_DAYS } from './config';
import { todayKey, daysAgoKeys } from './utils';

const FEED_PREFIX = 'feed/';
const META_PREFIX = 'meta/';

function feedPath(dateKey: string): string {
  return `${FEED_PREFIX}${dateKey}.json`;
}

function sourcesPath(): string {
  return `${META_PREFIX}sources.json`;
}

/**
 * Today's stories for the cron, which is about to overwrite the blob with what
 * it read plus what it fetched. Only a blob that does not exist yet counts as
 * empty; any other failure throws, so one storage blip aborts the run instead
 * of replacing a full day with a single cycle (and paying to re-enrich it).
 * Includes stories the model marked irrelevant, which the public reads hide.
 */
export async function readTodayStoriesForWrite(): Promise<Story[]> {
  const pathname = feedPath(todayKey());
  let blobUrl: string;
  try {
    blobUrl = (await head(pathname)).url;
  } catch (err) {
    if (err instanceof BlobNotFoundError) return [];
    throw new Error(`Reading ${pathname} failed at head`, { cause: err });
  }
  const res = await fetch(blobUrl);
  if (!res.ok) {
    throw new Error(`Reading ${pathname} failed: HTTP ${res.status}`);
  }
  const data: unknown = await res.json();
  if (!Array.isArray(data)) {
    throw new Error(`Reading ${pathname} failed: body is not an array`);
  }
  return data as Story[];
}

/**
 * Every retained day before today, for the cron's dedup. Slow feeds keep a post
 * listed for weeks, so checking yesterday alone would re-ingest (and pay to
 * re-enrich) the same post every other day. Includes rejected stories.
 */
export async function readPreviousStories(): Promise<Story[]> {
  const previousDays = daysAgoKeys(RETENTION_DAYS).slice(1);
  const days = await Promise.all(previousDays.map(readStoriesForDate));
  return days.flat();
}

async function readStoriesForDate(dateKey: string): Promise<Story[]> {
  try {
    const blobUrl = await findBlobUrl(feedPath(dateKey));
    if (!blobUrl) return [];
    const res = await fetch(blobUrl);
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data as Story[];
  } catch {
    return [];
  }
}

/** Public read. Rejected stories are stored so the cron remembers not to
 *  analyze them again, but they never leave through this function. */
export async function readStoriesForDays(days: number): Promise<Story[]> {
  const keys = daysAgoKeys(days);
  const results = await Promise.allSettled(
    keys.map((key) => readStoriesForDate(key))
  );
  // Keys run newest day first, so when a story sits in two daily blobs (it was
  // still on a front page at 00:00 UTC) the newer copy wins. Two copies with
  // one id would also collide as React keys.
  const seen = new Set<string>();
  const stories: Story[] = [];
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    for (const story of r.value) {
      if (story.relevant === false || seen.has(story.id)) continue;
      seen.add(story.id);
      stories.push(story);
    }
  }
  return stories;
}

export async function writeTodayStories(stories: readonly Story[]): Promise<void> {
  await put(feedPath(todayKey()), JSON.stringify(stories), {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

export async function readSourceHealth(): Promise<SourceHealth> {
  try {
    const blobUrl = await findBlobUrl(sourcesPath());
    if (!blobUrl) return defaultSourceHealth();
    const res = await fetch(blobUrl);
    if (!res.ok) return defaultSourceHealth();
    return (await res.json()) as SourceHealth;
  } catch {
    return defaultSourceHealth();
  }
}

export async function writeSourceHealth(health: SourceHealth): Promise<void> {
  await put(sourcesPath(), JSON.stringify(health), {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

export async function deleteOldBlobs(retentionDays: number): Promise<string[]> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - retentionDays);
  const cutoffKey = cutoff.toISOString().slice(0, 10);

  const allBlobs: ListBlobResult['blobs'] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: FEED_PREFIX, cursor });
    allBlobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  const toDelete: string[] = [];

  for (const blob of allBlobs) {
    const dateMatch = blob.pathname.match(/(\d{4}-\d{2}-\d{2})\.json$/);
    if (dateMatch && dateMatch[1] < cutoffKey) {
      toDelete.push(blob.url);
    }
  }

  if (toDelete.length > 0) {
    await del(toDelete);
  }

  return toDelete;
}

async function findBlobUrl(pathname: string): Promise<string | null> {
  try {
    const result = await head(pathname);
    return result.url;
  } catch {
    return null;
  }
}

function defaultSourceHealth(): SourceHealth {
  return {
    sources: {},
    updatedAt: new Date().toISOString(),
  };
}
