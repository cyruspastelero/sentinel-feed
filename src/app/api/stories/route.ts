import { NextRequest, NextResponse } from 'next/server';
import { readStoriesForDays } from '@/lib/storage';
import type { SourceId } from '@/lib/types';
import { VALID_SOURCE_SET } from '@/lib/sources';
import { PUBLIC_GET_HEADERS, RETENTION_DAYS, hasOnlyAllowedParams } from '@/lib/config';
import { sortStoriesByRank } from '@/lib/ranking';

const ALLOWED_PARAMS = ['days', 'source'] as const;

function parseDays(raw: string): number {
  const days = parseInt(raw, 10);
  return Number.isNaN(days) ? 1 : Math.min(Math.max(days, 1), RETENTION_DAYS);
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  if (!hasOnlyAllowedParams(searchParams, ALLOWED_PARAMS)) {
    return NextResponse.json(
      { error: 'Unsupported query parameter' },
      { status: 400, headers: PUBLIC_GET_HEADERS }
    );
  }

  const rawSource = searchParams.get('source');
  const source: SourceId | null =
    rawSource && VALID_SOURCE_SET.has(rawSource) ? (rawSource as SourceId) : null;

  const rawDays = searchParams.get('days');
  const days = parseDays(rawDays ?? '1');

  // The CDN caches on the full URL, so ?days=8, ?days=9, ... would each read
  // storage. Redirect rather than reject: released clients may send odd values.
  const isCanonical =
    searchParams.getAll('days').length <= 1 &&
    searchParams.getAll('source').length <= 1 &&
    (rawDays === null || rawDays === String(days)) &&
    rawSource === source;
  if (!isCanonical) {
    const target = new URL(request.nextUrl.pathname, request.url);
    if (rawDays !== null) target.searchParams.set('days', String(days));
    if (source) target.searchParams.set('source', source);
    return NextResponse.redirect(target, { status: 307, headers: PUBLIC_GET_HEADERS });
  }

  try {
    const stories = await readStoriesForDays(days);

    const filtered = source
      ? stories.filter((s) => s.source === source)
      : stories;

    // Rank blends per-source score percentile with AI importance, so score-less
    // RSS sources compete instead of sinking; recency breaks ties inside ranking.
    const sorted = sortStoriesByRank(filtered);

    return NextResponse.json(
      { stories: sorted, count: sorted.length },
      { headers: PUBLIC_GET_HEADERS }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal error';
    console.error('[stories] Failed:', message);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
