import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchCisaKev } from '../cisa-kev';
import { dedupeStoriesByUrl } from '../index';
import { isCritical } from '../../classification';

afterEach(() => vi.unstubAllGlobals());

function entry(overrides: Record<string, unknown> = {}) {
  return {
    cveID: 'CVE-2026-139968',
    vendorProject: 'Six Apart',
    product: 'Movable Type',
    vulnerabilityName: 'Six Apart Movable Type Code Injection Vulnerability',
    dateAdded: '2026-12-28',
    shortDescription: 'Six Apart Movable Type contains a code injection vulnerability.',
    knownRansomwareCampaignUse: 'Unknown',
    ...overrides,
  };
}

function stubCatalog(vulnerabilities: unknown, dateReleased = '2026-12-28T18:50:03.3861Z') {
  const mock = vi.fn().mockResolvedValueOnce(Response.json({ dateReleased, vulnerabilities }));
  vi.stubGlobal('fetch', mock);
  return mock;
}

describe('fetchCisaKev', () => {
  it('turns a catalog entry into a story', async () => {
    stubCatalog([entry()]);

    const [story] = await fetchCisaKev();

    expect(story).toMatchObject({
      id: 'cisa-kev-CVE-2026-139968',
      source: 'cisa-kev',
      title: 'CVE-2026-139968: Six Apart Movable Type Code Injection Vulnerability',
      url: 'https://nvd.nist.gov/vuln/detail/CVE-2026-139968',
      author: 'CISA',
      description: 'Six Apart Movable Type contains a code injection vulnerability.',
      tags: ['six apart'],
      score: null,
    });
    expect(isCritical(story)).toBe(true);
  });

  it('keeps every CVE through URL dedup', async () => {
    stubCatalog([entry(), entry({ cveID: 'CVE-2026-152654' })]);
    expect(dedupeStoriesByUrl(await fetchCisaKev())).toHaveLength(2);
  });

  it('dates entries from the latest release by its time, and older ones by day', async () => {
    stubCatalog([entry(), entry({ cveID: 'CVE-2026-1000', dateAdded: '2026-12-23' })]);

    const stories = await fetchCisaKev();

    expect(stories.map((s) => s.publishedAt)).toEqual([
      '2026-12-28T18:50:03.386Z',
      '2026-12-23T00:00:00.000Z',
    ]);
  });

  it('takes the newest entries wherever they sit in the file', async () => {
    const old = Array.from({ length: 60 }, (_, i) =>
      entry({ cveID: `CVE-2021-${1000 + i}`, dateAdded: '2021-11-03' })
    );
    stubCatalog([...old, entry()]);

    const stories = await fetchCisaKev();

    expect(stories[0].id).toBe('cisa-kev-CVE-2026-139968');
    expect(stories.length).toBeLessThan(old.length);
  });

  it('tags entries used in ransomware campaigns', async () => {
    stubCatalog([entry({ knownRansomwareCampaignUse: 'Known' })]);
    expect((await fetchCisaKev())[0].tags).toEqual(['six apart', 'ransomware']);
  });

  it('skips malformed entries and keeps the rest', async () => {
    stubCatalog([
      null,
      {},
      entry({ cveID: '../../evil' }),
      entry({ dateAdded: 'soon' }),
      entry(),
    ]);
    expect(await fetchCisaKev()).toHaveLength(1);
  });

  it('returns nothing for an empty catalog', async () => {
    stubCatalog([]);
    expect(await fetchCisaKev()).toEqual([]);
  });

  it('throws when the body is not a catalog', async () => {
    stubCatalog('oops');
    await expect(fetchCisaKev()).rejects.toThrow('CISA KEV');
  });

  it('throws on an HTTP error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('', { status: 403 })));
    await expect(fetchCisaKev()).rejects.toThrow('CISA KEV error: 403');
  });
});
