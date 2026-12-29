import { NextRequest, NextResponse } from 'next/server';
import {
  fetchAllSources,
  buildExistingUrlSet,
  dedupeStoriesByUrl,
} from '@/lib/fetchers';
import { enrichStories, isEnrichmentEnabled } from '@/lib/ai';
import {
  readTodayStoriesForWrite,
  readPreviousStories,
  writeTodayStories,
  readSourceHealth,
  writeSourceHealth,
} from '@/lib/storage';
import type { SourceHealth, Story } from '@/lib/types';
import { ENRICHMENT_RETRY_LIMIT } from '@/lib/config';
import { getSourceDisplayName } from '@/lib/sources';
import { verifyCronAuth } from '@/lib/cron-auth';

// Every fetcher runs in parallel at a 10s timeout each, plus one batched model call.
// 60s leaves headroom for the slowest source without letting the cron hang.
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  // Auth first: the route is public, so logging before the check lets anyone
  // write to the log stream by hitting the endpoint in a loop.
  const authError = verifyCronAuth(request, 'fetch');
  if (authError) return authError;

  try {
    console.log('[fetch] Cron invoked at', new Date().toISOString());
    const [existing, previous] = await Promise.all([
      readTodayStoriesForWrite(),
      readPreviousStories(),
    ]);
    const existingUrls = buildExistingUrlSet([...existing, ...previous]);
    console.log('[fetch] Existing stories:', existing.length);

    const results = await fetchAllSources(existingUrls);

    // Collapse cross-source duplicates (e.g. the same link on HN and Lobsters)
    // before enrichment so each story is analyzed and stored once.
    const allNew = dedupeStoriesByUrl(results.flatMap((r) => r.stories));

    // Stories a failed batch left bare ride along in the same call, newest
    // first, so an outage heals itself instead of leaving a day unsummarized.
    const retrying = isEnrichmentEnabled()
      ? existing
          .filter((s) => s.relevant !== false && !s.topic)
          .slice(-ENRICHMENT_RETRY_LIMIT)
      : [];

    const enriched = await enrichStories([...allNew, ...retrying]);
    const enrichedNew = enriched.slice(0, allNew.length);
    const retried = new Map<string, Story>(
      enriched.slice(allNew.length).map((s) => [s.id, s])
    );
    const relevant = enrichedNew.filter((s) => s.relevant);

    // Rejected stories are stored too (the public reads hide them). Dropping
    // them here would make every cron run fetch and analyze them again for as
    // long as they sit on a front page.
    const merged = [
      ...existing.map((s) => retried.get(s.id) ?? s),
      ...enrichedNew,
    ];
    await writeTodayStories(merged);

    const health = await readSourceHealth();
    const updatedSources = { ...health.sources };

    for (const result of results) {
      const sourceStories = relevant.filter((s) => s.source === result.source);
      updatedSources[result.source] = {
        name: getSourceDisplayName(result.source),
        lastFetchAt: new Date().toISOString(),
        lastFetchCount: sourceStories.length,
        status: result.error ? 'error' : 'healthy',
        errorMessage: result.error,
        totalStoriesToday:
          (health.sources[result.source]?.totalStoriesToday ?? 0) +
          sourceStories.length,
      };
    }

    const updatedHealth: SourceHealth = {
      sources: updatedSources,
      updatedAt: new Date().toISOString(),
    };
    await writeSourceHealth(updatedHealth);

    const response = {
      fetched: allNew.length,
      relevant: relevant.length,
      total: merged.filter((s) => s.relevant !== false).length,
      retried: retrying.length,
      sources: Object.fromEntries(
        results.map((r) => [r.source, { count: r.stories.length, error: r.error }])
      ),
    };

    console.log('[fetch] Done:', JSON.stringify(response));
    return NextResponse.json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal error';
    const stack = err instanceof Error ? err.stack : undefined;
    console.error('[fetch] Pipeline failed:', message, stack);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

