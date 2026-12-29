import { z } from 'zod';
import type { Story } from '../types';
import { createStory } from './create-story';
import { fetchCapped } from './fetch-capped';
import { CISA_KEV_LIMIT, FETCHER_TIMEOUT_MS } from '../config';

const KEV_FEED_URL =
  'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';

const catalogSchema = z.object({
  dateReleased: z.string(),
  vulnerabilities: z.array(z.unknown()),
});

const entrySchema = z.object({
  cveID: z.string().regex(/^CVE-\d{4}-\d{4,}$/),
  vendorProject: z.string(),
  vulnerabilityName: z.string().min(1),
  dateAdded: z.iso.date(),
  shortDescription: z.string(),
  knownRansomwareCampaignUse: z.string().optional(),
});

type KevEntry = z.infer<typeof entrySchema>;

export async function fetchCisaKev(): Promise<Story[]> {
  const res = await fetchCapped(KEV_FEED_URL, {
    headers: { Accept: 'application/json', 'User-Agent': 'SentinelFeed/1.0' },
    signal: AbortSignal.timeout(FETCHER_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`CISA KEV error: ${res.status}`);
  }

  const catalog = catalogSchema.safeParse(await res.json());
  if (!catalog.success) {
    throw new Error('CISA KEV returned an unexpected format', { cause: catalog.error });
  }

  // The file is the whole catalog since 2021, so pick the newest entries.
  return catalog.data.vulnerabilities
    .flatMap((raw) => {
      const entry = entrySchema.safeParse(raw);
      return entry.success ? [entry.data] : [];
    })
    .toSorted((a, b) => b.dateAdded.localeCompare(a.dateAdded))
    .slice(0, CISA_KEV_LIMIT)
    .map((entry) => toStory(entry, catalog.data.dateReleased));
}

function toStory(entry: KevEntry, dateReleased: string): Story {
  const ransomware = entry.knownRansomwareCampaignUse === 'Known';
  return createStory('cisa-kev', {
    id: `cisa-kev-${entry.cveID}`,
    title: `${entry.cveID}: ${entry.vulnerabilityName}`,
    // CISA's own per-CVE links differ only in the query string, which URL dedup
    // ignores, so they would all collapse into one story.
    url: `https://nvd.nist.gov/vuln/detail/${entry.cveID}`,
    author: 'CISA',
    description: entry.shortDescription || null,
    tags: [entry.vendorProject.toLowerCase(), ...(ransomware ? ['ransomware'] : [])],
    publishedAt: publishedAt(entry.dateAdded, dateReleased),
  });
}

/** Entries carry only a day. Midnight would age a fresh one out of the 24h view
 *  hours after CISA added it, so entries in the latest release use its time. */
function publishedAt(dateAdded: string, dateReleased: string): string {
  const released = new Date(dateReleased);
  const isLatestRelease =
    !Number.isNaN(released.getTime()) && released.toISOString().startsWith(dateAdded);
  return isLatestRelease ? released.toISOString() : new Date(dateAdded).toISOString();
}
