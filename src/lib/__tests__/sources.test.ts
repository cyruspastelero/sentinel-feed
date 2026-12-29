import { describe, it, expect } from 'vitest';
import {
  VALID_SOURCE_SET,
  SOURCE_FILTER_OPTIONS,
  getSourceConfig,
  getSourceDisplayName,
  formatScore,
} from '../sources';

describe('VALID_SOURCE_SET', () => {
  it('contains all known source IDs', () => {
    expect(VALID_SOURCE_SET.has('hackernews')).toBe(true);
    expect(VALID_SOURCE_SET.has('github-trending')).toBe(true);
    expect(VALID_SOURCE_SET.has('lobsters')).toBe(true);
    expect(VALID_SOURCE_SET.has('devto')).toBe(true);
  });

  it('contains the threat-intelligence sources', () => {
    expect(VALID_SOURCE_SET.has('mandiant')).toBe(true);
    expect(VALID_SOURCE_SET.has('unit42')).toBe(true);
    expect(VALID_SOURCE_SET.has('group-ib')).toBe(true);
    expect(VALID_SOURCE_SET.has('crowdstrike')).toBe(true);
  });

  it('has twelve sources', () => {
    expect(VALID_SOURCE_SET.size).toBe(12);
  });

  it('rejects unknown source IDs', () => {
    expect(VALID_SOURCE_SET.has('reddit')).toBe(false);
    expect(VALID_SOURCE_SET.has('')).toBe(false);
  });
});

describe('SOURCE_FILTER_OPTIONS', () => {
  it('starts with ALL option (null id)', () => {
    expect(SOURCE_FILTER_OPTIONS[0]).toEqual({ id: null, label: 'ALL' });
  });

  it('includes badge labels for each source', () => {
    const labels = SOURCE_FILTER_OPTIONS.map((o) => o.label);
    expect(labels).toContain('HN');
    expect(labels).toContain('GH');
    expect(labels).toContain('LO');
    expect(labels).toContain('DEV');
  });

  it('lists every source once after ALL, with a badge of at most three characters', () => {
    const labels = SOURCE_FILTER_OPTIONS.slice(1).map((o) => o.label);
    expect(labels).toEqual(['HN', 'GH', 'LO', 'DEV', 'DD', 'TM', 'IQ', 'MN', 'U42', 'GIB', 'CS', 'KEV']);
    expect(labels.every((label) => label.length <= 3)).toBe(true);
  });
});

describe('getSourceConfig', () => {
  it('returns config for known source', () => {
    const config = getSourceConfig('hackernews');
    expect(config.id).toBe('hackernews');
    expect(config.name).toBe('Hacker News');
    expect(config.badge).toBe('HN');
    expect(config.scoreUnit).toBe('pts');
  });

  it('returns fallback config for unknown source', () => {
    const config = getSourceConfig('unknown-source');
    expect(config.id).toBe('unknown-source');
    expect(config.name).toBe('unknown-source');
    expect(config.badge).toBe('UN');
    expect(config.scoreUnit).toBe('pts');
  });

  it('returns correct config for github-trending', () => {
    const config = getSourceConfig('github-trending');
    expect(config.name).toBe('GitHub Trending');
    expect(config.badge).toBe('GH');
    expect(config.scoreUnit).toBe('★');
  });
});

describe('threat-intelligence source configs', () => {
  it.each([
    ['mandiant', 'Google Mandiant', 'MN', 'badge-mn'],
    ['unit42', 'Unit 42', 'U42', 'badge-u42'],
    ['group-ib', 'Group-IB', 'GIB', 'badge-gib'],
    ['crowdstrike', 'CrowdStrike', 'CS', 'badge-cs'],
    ['cisa-kev', 'CISA KEV', 'KEV', 'badge-kev'],
  ])('%s has its own name, badge and class', (id, name, badge, badgeClass) => {
    const config = getSourceConfig(id);
    expect(config.name).toBe(name);
    expect(config.badge).toBe(badge);
    expect(config.badgeClass).toBe(badgeClass);
    expect(config.scoreUnit).toBe('pts');
  });
});

describe('getSourceDisplayName', () => {
  it('returns display name for known source', () => {
    expect(getSourceDisplayName('hackernews')).toBe('Hacker News');
    expect(getSourceDisplayName('devto')).toBe('Dev.to');
  });

  it('returns raw ID for unknown source', () => {
    expect(getSourceDisplayName('foo')).toBe('foo');
  });
});

describe('formatScore', () => {
  it('formats score with source unit', () => {
    expect(formatScore('hackernews', 1234)).toBe('1,234 pts');
    expect(formatScore('github-trending', 500)).toBe('500 ★');
    expect(formatScore('devto', 42)).toBe('42 ❤');
  });

  it('returns null for null score', () => {
    expect(formatScore('hackernews', null)).toBeNull();
  });

  it('returns null for zero score', () => {
    expect(formatScore('hackernews', 0)).toBeNull();
  });

  it('formats score for unknown source with default unit', () => {
    expect(formatScore('unknown', 10)).toBe('10 pts');
  });
});
