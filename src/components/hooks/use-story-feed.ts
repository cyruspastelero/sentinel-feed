'use client';

import { useEffect, useRef, useState } from 'react';
import type { Story, SourceHealth } from '@/lib/types';
import { API, REFRESH_INTERVAL_MS, ROLLING_DAY_BLOBS } from '@/lib/config';
import { type TimeRange, timeRangeToDays } from '@/lib/time-range';
import { useNow } from './use-now';

interface StoryFeed {
  readonly stories: readonly Story[];
  readonly health: SourceHealth;
  readonly rateLimited: boolean;
  readonly now: number;
}

/** Polls /api/stories and /api/sources every REFRESH_INTERVAL_MS, seeded from SSR data. */
export function useStoryFeed(
  initialStories: readonly Story[],
  initialHealth: SourceHealth,
  activeRange: TimeRange,
  renderedAt: number
): StoryFeed {
  const [stories, setStories] = useState<readonly Story[]>(initialStories);
  const [health, setHealth] = useState<SourceHealth>(initialHealth);
  const [rateLimited, setRateLimited] = useState(false);
  const [now, setNow] = useNow(renderedAt);
  const loadedDays = useRef(ROLLING_DAY_BLOBS);

  useEffect(() => {
    // Discard in-flight results if the range changed (effect re-ran).
    let cancelled = false;
    const days = timeRangeToDays(activeRange);

    async function refresh() {
      setNow(Date.now());
      try {
        const [storiesRes, healthRes] = await Promise.all([
          fetch(API.stories(days)),
          fetch(API.sources),
        ]);
        if (cancelled) return;
        if (storiesRes.status === 429 || healthRes.status === 429) {
          setRateLimited(true);
          return;
        }
        setRateLimited(false);
        if (storiesRes.ok) {
          const data = await storiesRes.json();
          if (cancelled) return;
          setStories(data.stories);
          loadedDays.current = days;
        }
        if (healthRes.ok) {
          const data = await healthRes.json();
          if (cancelled) return;
          setHealth(data);
        }
      } catch {
        // next poll retries
      }
    }

    const interval = setInterval(refresh, REFRESH_INTERVAL_MS);
    // A longer range needs days we have not loaded; do not wait for the poll.
    const catchUp = days > loadedDays.current ? setTimeout(refresh, 0) : undefined;
    return () => {
      cancelled = true;
      clearInterval(interval);
      clearTimeout(catchUp);
    };
  }, [activeRange, setNow]);

  return { stories, health, rateLimited, now };
}
