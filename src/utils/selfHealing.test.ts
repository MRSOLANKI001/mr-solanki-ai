import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOwnerHealthReport,
  isChunkLoadError,
  isThirdPartyNoiseError,
  mergeIncidentRecord,
  sanitizeErrorMessage,
  shouldAttemptChunkReload,
  summarizeIncidentHealth,
} from './selfHealing';

test('isThirdPartyNoiseError filters ads, extensions, ResizeObserver, and HMR noise', () => {
  assert.equal(isThirdPartyNoiseError('Script error.'), true);
  assert.equal(isThirdPartyNoiseError('ResizeObserver loop limit exceeded'), true);
  assert.equal(isThirdPartyNoiseError('Error', 'chrome-extension://abcdef/inject.js'), true);
  assert.equal(isThirdPartyNoiseError('Blocked doubleclick ad script'), true);
  assert.equal(isThirdPartyNoiseError('TypeError: Cannot read properties of undefined'), false);
});

test('isChunkLoadError recognizes stale Vite/Webpack dynamic import failures', () => {
  assert.equal(
    isChunkLoadError('Failed to fetch dynamically imported module: /assets/app-123.js'),
    true
  );
  assert.equal(isChunkLoadError('ChunkLoadError: Loading chunk 4 failed.'), true);
  assert.equal(isChunkLoadError('Network timeout on API'), false);
});

test('sanitizeErrorMessage redacts query strings, bearer tokens, and 4-digit codes', () => {
  const cleaned = sanitizeErrorMessage(
    'Failed https://example.com/api?token=secret123 Bearer abc.def.ghi PIN 4821 year 2026'
  );
  assert.ok(!cleaned.includes('token=secret123'));
  assert.ok(!cleaned.includes('abc.def.ghi'));
  assert.ok(!cleaned.includes('4821'));
  assert.ok(cleaned.includes('2026'));
  assert.ok(cleaned.includes('[redacted]'));
});

test('mergeIncidentRecord deduplicates identical incidents and increments count', () => {
  const first = mergeIncidentRecord(
    [],
    { source: 'window_error', message: 'Boom', autoRecovered: false },
    1000
  );
  const second = mergeIncidentRecord(
    first,
    { source: 'window_error', message: 'Boom', autoRecovered: true },
    2000
  );
  assert.equal(second.length, 1);
  assert.equal(second[0].count, 2);
  assert.equal(second[0].autoRecovered, true);
  assert.equal(second[0].lastAt, 2000);
});

test('shouldAttemptChunkReload enforces 60s loop guard cooldown', () => {
  assert.equal(shouldAttemptChunkReload(null, 10_000), true);
  assert.equal(shouldAttemptChunkReload(10_000, 20_000), false);
  assert.equal(shouldAttemptChunkReload(10_000, 80_000), true);
});

test('summarizeIncidentHealth and buildOwnerHealthReport produce actionable summary', () => {
  const incidents = [
    {
      id: '1',
      source: 'third_party_blocked' as const,
      message: 'Script error.',
      count: 3,
      firstAt: 1,
      lastAt: 2,
      autoRecovered: true,
    },
    {
      id: '2',
      source: 'chunk_reload' as const,
      message: 'Loading chunk 1 failed',
      count: 1,
      firstAt: 2,
      lastAt: 3,
      autoRecovered: true,
    },
  ];
  const summary = summarizeIncidentHealth(incidents);
  assert.equal(summary.totalRealErrors, 0);
  assert.equal(summary.autoRecoveredCount, 1);
  assert.equal(summary.thirdPartyBlockedCount, 3);
  const report = buildOwnerHealthReport('MR SOLANKI AI', incidents, {
    ok: true,
    version: '2026.12.24',
    checkedAt: 5,
  });
  assert.ok(report.includes('Server: Online (v2026.12.24)'));
  assert.ok(report.includes('Third-Party Shielded: 3'));
});
