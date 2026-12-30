import {readFileSync} from 'node:fs';

const minimumMs = 120 * 60 * 1000;
const thresholds = {controlP95Ms: 100, largeP95Ms: 1000, peakCoreGrowthBytes: 64 * 1024 * 1024};
const integrityKeys = ['duplicateEffects', 'lostEdits', 'orphanLeases', 'leakedSecrets'];
const count = value => Number.isSafeInteger(value) && value >= 0;
function p95(values) {
  return values.length ? values.toSorted((a, b) => a - b)[Math.ceil(values.length * .95) - 1] : null;
}

export function verifySoak(receipt) {
  const {samples, counters, baseline, summary, status} = receipt;
  if (!Array.isArray(samples) || !counters || !/^[0-9a-f]{40}$/.test(receipt.revision) ||
      !/^[0-9a-f]{64}$/.test(receipt.sourceDigest)) throw Error('Malformed soak receipt');
  if (counters.calls !== samples.length || !integrityKeys.every(key => count(counters[key])) ||
      !['coreCrashes', 'recoveredLeases', 'interrupted'].every(key => count(counters[key]))) {
    throw Error('Soak counters are inconsistent');
  }
  let elapsedMs = 0;
  for (const [cycle, sample] of samples.entries()) {
    if (!sample || sample.cycle !== cycle || !count(sample.elapsedMs) || sample.elapsedMs < elapsedMs ||
        !Array.isArray(sample.controls) || sample.controls.length !== 8 || !sample.controls.every(count) ||
        sample.discoveryMs !== null && !count(sample.discoveryMs)) throw Error('Malformed soak observation');
    elapsedMs = sample.elapsedMs;
  }
  const failures = integrityKeys.filter(key => counters[key] > 0);
  if (status === 'failed') failures.push('Runner reported failure');
  if (status === 'passed') {
    if (receipt.full !== true || receipt.docker !== true || !(receipt.minutes >= 120) ||
        !summary || !count(summary.elapsedMs) || summary.elapsedMs < Math.max(elapsedMs, minimumMs) ||
        samples.length < 100 || counters.coreCrashes < 1 || counters.recoveredLeases < 1 ||
        counters.interrupted < 2 || !Number.isFinite(Date.parse(receipt.finishedAt))) {
      failures.push('Incomplete full-run evidence');
    }
    if (!count(baseline?.coreBytes) || baseline.coreBytes === 0 ||
        !samples.every(sample => count(sample.coreBytes) && sample.coreBytes > 0)) {
      failures.push('Missing memory samples');
    } else {
      const measurements = {
        controlP95Ms: p95(samples.flatMap(sample => sample.controls)),
        largeP95Ms: p95(samples.flatMap(sample => sample.discoveryMs === null ? [] : [sample.discoveryMs])),
        peakCoreGrowthBytes: Math.max(0, ...samples.map(sample => sample.coreBytes - baseline.coreBytes)),
      };
      for (const [name, limit] of Object.entries(thresholds)) {
        const measured = measurements[name];
        if (!count(measured) || measured >= limit || measured !== summary?.[name]) failures.push(name);
      }
    }
  } else if (!['baseline', 'running', 'preview-passed', 'failed'].includes(status)) {
    throw Error('Unknown soak status');
  }
  return {
    verdict: failures.length ? 'failed' : status === 'passed' ? 'passed' : 'pending',
    runnerStatus: status, revision: receipt.revision, sourceDigest: receipt.sourceDigest,
    elapsedMs: status === 'passed' && count(summary?.elapsedMs) ? summary.elapsedMs : elapsedMs,
    observations: samples.length, counters, failures,
  };
}

if (import.meta.main) {
  if (process.argv.length !== 3) throw Error('Usage: node test/phase3-soak-status.mjs <result.json>');
  const result = verifySoak(JSON.parse(readFileSync(process.argv[2], 'utf8')));
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.verdict === 'passed' ? 0 : result.verdict === 'pending' ? 2 : 1;
}
