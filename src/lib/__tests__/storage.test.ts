import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Story } from '../types';

vi.mock('@vercel/blob', () => {
  class BlobNotFoundError extends Error {}
  return {
    head: vi.fn(),
    put: vi.fn(),
    del: vi.fn(),
    list: vi.fn(),
    BlobNotFoundError,
  };
});

import { head, BlobNotFoundError } from '@vercel/blob';
import {
  readTodayStoriesForWrite,
  readPreviousStories,
  readStoriesForDays,
} from '../storage';

const mockHead = vi.mocked(head);
const mockFetch = vi.fn();

function makeStory(overrides: Partial<Story> = {}): Story {
  return {
    id: 'hn-1',
    source: 'hackernews',
    title: 'Story',
    url: 'https://example.com',
    score: 10,
    author: null,
    description: null,
    tags: [],
    summary: null,
    relevant: true,
    fetchedAt: '2026-04-01T12:00:00Z',
    publishedAt: null,
    topic: null,
    importance: null,
    ...overrides,
  };
}

function blobFound(pathname: string) {
  return { url: `https://blob.test/${pathname}` } as never;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

describe('storage reads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('readTodayStoriesForWrite', () => {
    it('treats a blob that does not exist yet as an empty day', async () => {
      mockHead.mockRejectedValueOnce(new BlobNotFoundError());

      expect(await readTodayStoriesForWrite()).toEqual([]);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('throws when the blob lookup fails for any other reason', async () => {
      mockHead.mockRejectedValueOnce(new Error('service unavailable'));

      await expect(readTodayStoriesForWrite()).rejects.toThrow(/failed at head/);
    });

    it('throws when the blob body cannot be fetched', async () => {
      mockHead.mockImplementationOnce(async (p) => blobFound(String(p)));
      mockFetch.mockResolvedValueOnce(jsonResponse({}, 503));

      await expect(readTodayStoriesForWrite()).rejects.toThrow(/HTTP 503/);
    });

    it('throws when the blob body is not an array', async () => {
      mockHead.mockImplementationOnce(async (p) => blobFound(String(p)));
      mockFetch.mockResolvedValueOnce(jsonResponse({ oops: true }));

      await expect(readTodayStoriesForWrite()).rejects.toThrow(/not an array/);
    });

    it('returns every stored story, including the ones the model rejected', async () => {
      const stored = [makeStory({ id: 'a' }), makeStory({ id: 'b', relevant: false })];
      mockHead.mockImplementationOnce(async (p) => blobFound(String(p)));
      mockFetch.mockResolvedValueOnce(jsonResponse(stored));

      expect((await readTodayStoriesForWrite()).map((s) => s.id)).toEqual(['a', 'b']);
    });
  });

  describe('readPreviousStories', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-04-08T01:00:00Z'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('reads the six days before today, rejected stories included', async () => {
      mockHead.mockImplementation(async (p) => blobFound(String(p)));
      mockFetch.mockImplementation(async (url) =>
        jsonResponse([makeStory({ id: String(url), relevant: false })])
      );

      expect((await readPreviousStories()).map((s) => s.id)).toEqual([
        'https://blob.test/feed/2026-04-07.json',
        'https://blob.test/feed/2026-04-06.json',
        'https://blob.test/feed/2026-04-05.json',
        'https://blob.test/feed/2026-04-04.json',
        'https://blob.test/feed/2026-04-03.json',
        'https://blob.test/feed/2026-04-02.json',
      ]);
    });
  });

  describe('readStoriesForDays', () => {
    it('hides rejected stories and keeps the newest copy of a story stored on two days', async () => {
      const today = [
        makeStory({ id: 'both', summary: 'today copy' }),
        makeStory({ id: 'rejected', relevant: false }),
      ];
      const yesterday = [
        makeStory({ id: 'both', summary: 'yesterday copy' }),
        makeStory({ id: 'old' }),
      ];
      mockHead.mockImplementation(async (p) => blobFound(String(p)));
      mockFetch
        .mockResolvedValueOnce(jsonResponse(today))
        .mockResolvedValueOnce(jsonResponse(yesterday));

      const stories = await readStoriesForDays(2);

      expect(stories.map((s) => [s.id, s.summary])).toEqual([
        ['both', 'today copy'],
        ['old', null],
      ]);
    });

    it('returns an empty feed instead of throwing when storage is down', async () => {
      mockHead.mockRejectedValue(new Error('service unavailable'));

      expect(await readStoriesForDays(2)).toEqual([]);
    });
  });
});
