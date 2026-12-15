import test from 'node:test';
import assert from 'node:assert/strict';
import { formatBytes, formatDuration, formatPercent, formatRate, timeAgo, roleAtLeast, initials } from '../../frontend/src/utils/format.js';
import { statusInfo, connectionInfo, NO_STATUS, SEVERITY_TO_STATUS } from '../../frontend/src/utils/status.js';
import { layoutNodes } from '../../frontend/src/utils/layout.js';
import { statusFromScoreKey } from '../../frontend/src/utils/health.js';

test('missing readings render as a dash, never as zero', () => {
  assert.equal(formatPercent(null), '—');
  assert.equal(formatPercent(undefined), '—');
  assert.equal(formatBytes(null), '—');
  assert.equal(formatRate(null), '—');
  assert.equal(formatDuration(null), '—');
  assert.equal(formatPercent(0), '0%');
});

test('formatters', () => {
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(5 * 1024 ** 3), '5.0 GB');
  assert.equal(formatDuration(90061), '1d 1h');
  assert.equal(formatDuration(3700), '1h 1m');
  assert.equal(timeAgo(null), 'never');
  assert.equal(timeAgo(new Date(Date.now() - 5 * 60e3)), '5 min ago');
  assert.equal(initials('Rudranil Manna'), 'RM');
});

test('role hierarchy', () => {
  assert.equal(roleAtLeast('admin', 'technician'), true);
  assert.equal(roleAtLeast('technician', 'admin'), false);
  assert.equal(roleAtLeast('viewer', 'technician'), false);
  assert.equal(roleAtLeast(undefined, 'viewer'), false);
});

test('status palette: unknown is neutral, never "healthy"', () => {
  assert.equal(statusInfo(null), NO_STATUS);
  assert.equal(statusInfo('bogus'), NO_STATUS);
  assert.equal(statusInfo('healthy').label, 'Healthy');
  assert.equal(connectionInfo('disconnected').label, 'Disconnected');
  assert.equal(connectionInfo('nonsense').key, 'waiting');
  assert.deepEqual(SEVERITY_TO_STATUS, { info: 'watch', warning: 'warning', critical: 'critical' });
});

test('lab-wide health bands match the backend', () => {
  assert.equal(statusFromScoreKey(null), null);
  assert.equal(statusFromScoreKey(100), 'healthy');
  assert.equal(statusFromScoreKey(70), 'watch');
  assert.equal(statusFromScoreKey(50), 'warning');
  assert.equal(statusFromScoreKey(10), 'critical');
});

test('map layout is deterministic, in bounds and collision-free for a typical lab', () => {
  const ids = Array.from({ length: 30 }, (_, i) => `WS-${String(i).padStart(4, '0')}`);
  const a = layoutNodes(ids),
    b = layoutNodes([...ids].reverse());
  assert.deepEqual(a, b);
  const pts = Object.values(a);
  for (const p of pts) {
    assert.ok(p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100);
  }
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      assert.ok(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) > 3.5, 'two icons overlap');
    }
  assert.deepEqual(layoutNodes([]), {});
});
