import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Story } from '../../types';

vi.mock('../hackernews', () => ({
  fetchHackerNews: vi.fn(),
}));

vi.mock('../github-trending', () => ({
  fetchGithubTrending: vi.fn(),
}));

vi.mock('../lobsters', () => ({
  fetchLobsters: vi.fn(),
}));

vi.mock('../devto', () => ({
  fetchDevto: vi.fn(),
}));

vi.mock('../dailydev', () => ({
  fetchDailyDev: vi.fn(),
}));

vi.mock('../techmeme', () => ({
  fetchTechmeme: vi.fn(),
}));

vi.mock('../infoq', () => ({
  fetchInfoQ: vi.fn(),
}));

vi.mock('../mandiant', () => ({
  fetchMandiant: vi.fn(),
}));

vi.mock('../unit42', () => ({
  fetchUnit42: vi.fn(),
}));

vi.mock('../group-ib', () => ({
  fetchGroupIb: vi.fn(),
}));

vi.mock('../crowdstrike', () => ({
  fetchCrowdStrike: vi.fn(),
}));

vi.mock('../cisa-kev', () => ({
  fetchCisaKev: vi.fn(),
}));

import {
  fetchAllSources,
  buildExistingUrlSet,
  dedupeStoriesByUrl,
} from '../index';
import { fetchHackerNews } from '../hackernews';
import { fetchGithubTrending } from '../github-trending';
import { fetchLobsters } from '../lobsters';
import { fetchDevto } from '../devto';
import { fetchDailyDev } from '../dailydev';
import { fetchTechmeme } from '../techmeme';
import { fetchInfoQ } from '../infoq';
import { fetchMandiant } from '../mandiant';
import { fetchUnit42 } from '../unit42';
import { fetchGroupIb } from '../group-ib';
import { fetchCrowdStrike } from '../crowdstrike';
import { fetchCisaKev } from '../cisa-kev';

const mockFetchHN = vi.mocked(fetchHackerNews);
const mockFetchGH = vi.mocked(fetchGithubTrending);
const mockFetchLO = vi.mocked(fetchLobsters);
const mockFetchDev = vi.mocked(fetchDevto);
const mockFetchDD = vi.mocked(fetchDailyDev);
const mockFetchTM = vi.mocked(fetchTechmeme);
const mockFetchIQ = vi.mocked(fetchInfoQ);
const mockFetchMN = vi.mocked(fetchMandiant);
const mockFetchU42 = vi.mocked(fetchUnit42);
const mockFetchGIB = vi.mocked(fetchGroupIb);
const mockFetchCS = vi.mocked(fetchCrowdStrike);
const mockFetchKEV = vi.mocked(fetchCisaKev);

function makeStory(overrides: Partial<Story>): Story {
  return {
    id: 'test-1',
    source: 'hackernews',
    title: 'Test',
    url: 'https://example.com',
    score: 100,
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

describe('fetchAllSources', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns results from all sources', async () => {
    mockFetchHN.mockResolvedValueOnce([
      makeStory({ id: 'hn-1', url: 'https://hn.com/1' }),
    ]);
    mockFetchGH.mockResolvedValueOnce([
      makeStory({
        id: 'gh-1',
        source: 'github-trending',
        url: 'https://github.com/a/b',
      }),
    ]);
    mockFetchLO.mockResolvedValueOnce([
      makeStory({
        id: 'lo-1',
        source: 'lobsters',
        url: 'https://lobste.rs/s/abc',
      }),
    ]);
    mockFetchDev.mockResolvedValueOnce([
      makeStory({ id: 'dev-1', source: 'devto', url: 'https://dev.to/x' }),
    ]);
    mockFetchDD.mockResolvedValueOnce([
      makeStory({ id: 'dd-1', source: 'dailydev', url: 'https://daily.dev/x' }),
    ]);
    mockFetchTM.mockResolvedValueOnce([
      makeStory({ id: 'tm-1', source: 'techmeme', url: 'https://techmeme.com/x' }),
    ]);
    mockFetchIQ.mockResolvedValueOnce([
      makeStory({ id: 'iq-1', source: 'infoq', url: 'https://infoq.com/x' }),
    ]);
    mockFetchMN.mockResolvedValueOnce([
      makeStory({ id: 'mandiant-1', source: 'mandiant', url: 'https://example.com/mandiant' }),
    ]);
    mockFetchU42.mockResolvedValueOnce([
      makeStory({ id: 'unit42-1', source: 'unit42', url: 'https://example.com/unit42' }),
    ]);
    mockFetchGIB.mockResolvedValueOnce([
      makeStory({ id: 'group-ib-1', source: 'group-ib', url: 'https://example.com/group-ib' }),
    ]);
    mockFetchCS.mockResolvedValueOnce([
      makeStory({ id: 'crowdstrike-1', source: 'crowdstrike', url: 'https://example.com/crowdstrike' }),
    ]);
    mockFetchKEV.mockResolvedValueOnce([
      makeStory({ id: 'cisa-kev-1', source: 'cisa-kev', url: 'https://example.com/cisa-kev' }),
    ]);

    const results = await fetchAllSources(new Set());
    expect(results).toHaveLength(12);
    expect(results[0].source).toBe('hackernews');
    expect(results[1].source).toBe('github-trending');
    expect(results[2].source).toBe('lobsters');
    expect(results[3].source).toBe('devto');
    expect(results[4].source).toBe('dailydev');
    expect(results[5].source).toBe('techmeme');
    expect(results[6].source).toBe('infoq');
    expect(results[7].source).toBe('mandiant');
    expect(results[8].source).toBe('unit42');
    expect(results[9].source).toBe('group-ib');
    expect(results[10].source).toBe('crowdstrike');
    expect(results[11].source).toBe('cisa-kev');
  });

  it('deduplicates against existing URLs', async () => {
    mockFetchHN.mockResolvedValueOnce([
      makeStory({ id: 'hn-1', url: 'https://example.com/existing' }),
      makeStory({ id: 'hn-2', url: 'https://example.com/new' }),
    ]);
    mockFetchGH.mockResolvedValueOnce([]);
    mockFetchLO.mockResolvedValueOnce([]);
    mockFetchDev.mockResolvedValueOnce([]);
    mockFetchDD.mockResolvedValueOnce([]);
    mockFetchTM.mockResolvedValueOnce([]);
    mockFetchIQ.mockResolvedValueOnce([]);
    mockFetchMN.mockResolvedValueOnce([]);
    mockFetchU42.mockResolvedValueOnce([]);
    mockFetchGIB.mockResolvedValueOnce([]);
    mockFetchCS.mockResolvedValueOnce([]);
    mockFetchKEV.mockResolvedValueOnce([]);

    const existing = new Set(['example.com/existing']);
    const results = await fetchAllSources(existing);

    expect(results[0].stories).toHaveLength(1);
    expect(results[0].stories[0].id).toBe('hn-2');
  });

  it('skips posts older than the retention window, but keeps undated ones', async () => {
    const daysAgo = (days: number) =>
      new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    mockFetchMN.mockResolvedValueOnce([
      makeStory({ id: 'recent', url: 'https://example.com/1', publishedAt: daysAgo(6) }),
      makeStory({ id: 'old', url: 'https://example.com/2', publishedAt: daysAgo(8) }),
      makeStory({ id: 'undated', url: 'https://example.com/3', publishedAt: null }),
    ]);

    const results = await fetchAllSources(new Set());

    const mandiant = results.find((r) => r.source === 'mandiant');
    expect(mandiant?.stories.map((s) => s.id)).toEqual(['recent', 'undated']);
  });

  it('handles source errors gracefully', async () => {
    mockFetchHN.mockRejectedValueOnce(new Error('HN is down'));
    mockFetchGH.mockResolvedValueOnce([
      makeStory({ id: 'gh-1', source: 'github-trending' }),
    ]);
    mockFetchLO.mockResolvedValueOnce([]);
    mockFetchDev.mockResolvedValueOnce([]);
    mockFetchDD.mockResolvedValueOnce([]);
    mockFetchTM.mockResolvedValueOnce([]);
    mockFetchIQ.mockResolvedValueOnce([]);
    mockFetchMN.mockResolvedValueOnce([]);
    mockFetchU42.mockResolvedValueOnce([]);
    mockFetchGIB.mockResolvedValueOnce([]);
    mockFetchCS.mockResolvedValueOnce([]);
    mockFetchKEV.mockResolvedValueOnce([]);

    const results = await fetchAllSources(new Set());

    expect(results[0].source).toBe('hackernews');
    expect(results[0].stories).toHaveLength(0);
    expect(results[0].error).toBe('HN is down');

    expect(results[1].source).toBe('github-trending');
    expect(results[1].stories).toHaveLength(1);
    expect(results[1].error).toBeNull();
  });

  it('handles all sources failing', async () => {
    mockFetchHN.mockRejectedValueOnce(new Error('HN error'));
    mockFetchGH.mockRejectedValueOnce(new Error('GH error'));
    mockFetchLO.mockRejectedValueOnce(new Error('LO error'));
    mockFetchDev.mockRejectedValueOnce(new Error('DEV error'));
    mockFetchDD.mockRejectedValueOnce(new Error('DD error'));
    mockFetchTM.mockRejectedValueOnce(new Error('TM error'));
    mockFetchIQ.mockRejectedValueOnce(new Error('IQ error'));
    mockFetchMN.mockRejectedValueOnce(new Error('MN error'));
    mockFetchU42.mockRejectedValueOnce(new Error('U42 error'));
    mockFetchGIB.mockRejectedValueOnce(new Error('GIB error'));
    mockFetchCS.mockRejectedValueOnce(new Error('CS error'));

    const results = await fetchAllSources(new Set());

    expect(results).toHaveLength(12);
    expect(results[0].error).toBe('HN error');
    expect(results[1].error).toBe('GH error');
    expect(results[2].error).toBe('LO error');
    expect(results[3].error).toBe('DEV error');
    expect(results[4].error).toBe('DD error');
    expect(results[5].error).toBe('TM error');
    expect(results[6].error).toBe('IQ error');
    expect(results[7].error).toBe('MN error');
    expect(results[8].error).toBe('U42 error');
    expect(results[9].error).toBe('GIB error');
    expect(results[10].error).toBe('CS error');
  });

  it('handles non-Error throws', async () => {
    mockFetchHN.mockRejectedValueOnce('string error');
    mockFetchGH.mockResolvedValueOnce([]);
    mockFetchLO.mockResolvedValueOnce([]);
    mockFetchDev.mockResolvedValueOnce([]);
    mockFetchDD.mockResolvedValueOnce([]);
    mockFetchTM.mockResolvedValueOnce([]);
    mockFetchIQ.mockResolvedValueOnce([]);
    mockFetchMN.mockResolvedValueOnce([]);
    mockFetchU42.mockResolvedValueOnce([]);
    mockFetchGIB.mockResolvedValueOnce([]);
    mockFetchCS.mockResolvedValueOnce([]);
    mockFetchKEV.mockResolvedValueOnce([]);

    const results = await fetchAllSources(new Set());
    expect(results[0].error).toBe('Unknown error');
  });

  it('drops stories whose URL is not http(s), so a poisoned feed link never lands in storage', async () => {
    mockFetchHN.mockResolvedValueOnce([
      makeStory({ id: 'hn-safe', url: 'https://example.com/ok' }),
      makeStory({ id: 'hn-js', url: 'javascript:alert(1)' }),
      makeStory({ id: 'hn-data', url: 'data:text/html,<script>alert(1)</script>' }),
    ]);
    mockFetchGH.mockResolvedValueOnce([]);
    mockFetchLO.mockResolvedValueOnce([]);
    mockFetchDev.mockResolvedValueOnce([]);
    mockFetchDD.mockResolvedValueOnce([]);
    mockFetchTM.mockResolvedValueOnce([]);
    mockFetchIQ.mockResolvedValueOnce([]);
    mockFetchMN.mockResolvedValueOnce([]);
    mockFetchU42.mockResolvedValueOnce([]);
    mockFetchGIB.mockResolvedValueOnce([]);
    mockFetchCS.mockResolvedValueOnce([]);
    mockFetchKEV.mockResolvedValueOnce([]);

    const results = await fetchAllSources(new Set());

    expect(results[0].stories.map((s) => s.id)).toEqual(['hn-safe']);
  });
});

describe('buildExistingUrlSet', () => {
  it('builds a set of normalized URLs', () => {
    const stories = [
      makeStory({ url: 'https://example.com/a' }),
      makeStory({ url: 'https://example.com/b/' }),
    ];

    const set = buildExistingUrlSet(stories);
    expect(set.has('example.com/a')).toBe(true);
    expect(set.has('example.com/b')).toBe(true);
  });

  it('returns empty set for empty input', () => {
    const set = buildExistingUrlSet([]);
    expect(set.size).toBe(0);
  });
});

describe('dedupeStoriesByUrl', () => {
  it('keeps the first story when two sources share a URL', () => {
    const hn = makeStory({ id: 'hn-1', source: 'hackernews', url: 'https://example.com/post' });
    const lo = makeStory({ id: 'lo-1', source: 'lobsters', url: 'https://example.com/post/' });

    const result = dedupeStoriesByUrl([hn, lo]);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('hn-1');
  });

  it('preserves order and keeps distinct URLs', () => {
    const a = makeStory({ id: 'a', url: 'https://example.com/a' });
    const b = makeStory({ id: 'b', url: 'https://example.com/b' });

    const result = dedupeStoriesByUrl([a, b]);

    expect(result.map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('returns empty array for empty input', () => {
    expect(dedupeStoriesByUrl([])).toEqual([]);
  });
});
