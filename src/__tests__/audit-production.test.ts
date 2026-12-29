import { describe, it, expect } from 'vitest';
import { findBlockingAdvisories } from '../../scripts/audit-production.mjs';

function advisory(id: string, severity: string) {
  return { url: `https://github.com/advisories/${id}`, severity, title: `Title ${id}` };
}

const ACCEPTED = { 'GHSA-aaaa-aaaa-aaaa': 'reason' };

describe('findBlockingAdvisories', () => {
  it('blocks a high or critical advisory that is not accepted', () => {
    const report = {
      vulnerabilities: {
        next: { via: [advisory('GHSA-bbbb-bbbb-bbbb', 'critical')] },
        zod: { via: [advisory('GHSA-cccc-cccc-cccc', 'high')] },
      },
    };

    expect(findBlockingAdvisories(report, ACCEPTED).map((a) => a.id)).toEqual([
      'GHSA-bbbb-bbbb-bbbb',
      'GHSA-cccc-cccc-cccc',
    ]);
  });

  it('lets through accepted advisories, lower severities, and dependents of either', () => {
    const report = {
      vulnerabilities: {
        domutils: { via: [advisory('GHSA-aaaa-aaaa-aaaa', 'high')] },
        cheerio: { via: ['domutils'] },
        semver: { via: [advisory('GHSA-dddd-dddd-dddd', 'moderate')] },
      },
    };

    expect(findBlockingAdvisories(report, ACCEPTED)).toEqual([]);
  });

  it('still blocks a new advisory in a package that already has an accepted one', () => {
    const report = {
      vulnerabilities: {
        domutils: {
          via: [
            advisory('GHSA-aaaa-aaaa-aaaa', 'high'),
            advisory('GHSA-eeee-eeee-eeee', 'high'),
          ],
        },
      },
    };

    expect(findBlockingAdvisories(report, ACCEPTED).map((a) => a.id)).toEqual([
      'GHSA-eeee-eeee-eeee',
    ]);
  });

  it('throws when the audit itself failed, instead of passing', () => {
    expect(() => findBlockingAdvisories({ error: { code: 'ENOTFOUND' } }, ACCEPTED)).toThrow(
      /no vulnerability report/
    );
  });
});
