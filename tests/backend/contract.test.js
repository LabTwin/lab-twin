import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateBatch, validateHardware } from '../../backend/src/utils/sampleValidator.js';
import { evaluateSamples } from '../../backend/src/services/alertEngine.js';
import { DEFAULT_THRESHOLDS } from '../../backend/src/config/defaults.js';

const agentDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../agent');
const py = process.env.PYTHON || 'python3';
const script =
  'import json,sys;from labtwin_agent.collector import Collector;from labtwin_agent.hardware import hardware_info;c=Collector();print(json.dumps({"s":[c.sample(),c.sample()],"h":hardware_info()},allow_nan=False))';
const run = spawnSync(py, ['-c', script], { cwd: agentDir, encoding: 'utf8', timeout: 60000 });
const toolingMissing = Boolean(run.error) || /ModuleNotFoundError/.test(run.stderr || '');
const skip =
  run.status !== 0 && toolingMissing ? `agent tooling not installed: ${(run.stderr || String(run.error)).trim().split('\n').pop()}` : false;

test('real agent samples validate and produce a healthy, alert-free evaluation on an idle machine', { skip }, () => {
  assert.equal(run.status, 0, `the agent failed to produce samples: ${run.stderr}`);
  const { s, h } = JSON.parse(run.stdout);
  const batch = validateBatch({ samples: s }, { maxAgeMs: 86400e3 });
  assert.equal(batch.length, 2);
  for (const sample of batch) {
    assert.ok(['available', 'unavailable', 'permission_denied', 'sensor_error', 'not_supported'].includes(sample.temperature.status));
    assert.ok(sample.cpu.percent >= 0 && sample.cpu.percent <= 100);
  }
  const hw = validateHardware(h);
  assert.ok(hw.hostname && hw.cpuModel && hw.ramTotalBytes > 0);
  const alerts = evaluateSamples(batch, DEFAULT_THRESHOLDS).filter((a) => a.rule === 'temp_high');
  assert.equal(alerts.length, 0, 'no temperature alert may come from a machine whose sensor is unavailable');
});
