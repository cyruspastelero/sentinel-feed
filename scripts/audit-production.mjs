// CI gate: fails when a production dependency has a high or critical advisory
// that is not listed below. `npm audit` has no way to accept a single advisory,
// and lowering --audit-level would hide every future one as well.
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const BLOCKING_SEVERITIES = new Set(['high', 'critical']);

const CHEERIO_REASON =
  'Denial of service through a hostile document. cheerio only runs in the cron, on a fixed list of feeds, so the worst case is one failed fetch cycle. cheerio 1.2.0 (latest) breaks when the patched version is forced (checked 2026-12-29).';

/** Advisory id to the reason it is accepted. Remove an entry once cheerio
 *  ships a release that depends on the patched version. */
const ACCEPTED_ADVISORIES = {
  'GHSA-42h4-gpjh-8xhf': CHEERIO_REASON, // domutils removeSubsets()
  'GHSA-67qx-9g9r-35qr': CHEERIO_REASON, // domutils getFeed()
  'GHSA-wp8c-jm64-5g84': CHEERIO_REASON, // parse5 surrogate pairing
};

/**
 * @param {any} report Parsed output of `npm audit --json`.
 * @param {Record<string, string>} accepted
 * @returns {{ id: string, package: string, severity: string, title: string }[]}
 */
export function findBlockingAdvisories(report, accepted) {
  if (!report?.vulnerabilities) {
    throw new Error(
      `npm audit returned no vulnerability report: ${JSON.stringify(report?.error ?? report)}`
    );
  }
  // String entries in `via` name another vulnerable package, which has its own
  // entry; only the objects are advisories.
  return Object.entries(report.vulnerabilities).flatMap(([name, { via }]) =>
    via
      .filter((v) => typeof v === 'object' && BLOCKING_SEVERITIES.has(v.severity))
      .map((v) => ({
        id: v.url.split('/').pop(),
        package: name,
        severity: v.severity,
        title: v.title,
      }))
      .filter((advisory) => !Object.hasOwn(accepted, advisory.id))
  );
}

function main() {
  // npm exits non-zero whenever it finds anything, so the exit code is ignored
  // and the report itself decides.
  const { stdout, error } = spawnSync('npm', ['audit', '--omit=dev', '--json'], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  if (error) throw new Error('Running npm audit failed', { cause: error });

  const blocking = findBlockingAdvisories(JSON.parse(stdout), ACCEPTED_ADVISORIES);
  for (const a of blocking) {
    console.error(`${a.severity} ${a.package} ${a.id}: ${a.title}`);
  }
  if (blocking.length > 0) process.exit(1);
  console.log(
    `No blocking advisories (${Object.keys(ACCEPTED_ADVISORIES).length} accepted, see scripts/audit-production.mjs)`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
