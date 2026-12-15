import { validateBatch, validateHardware, SampleError } from '../utils/sampleValidator.js';
import { ingestBatch } from '../services/ingestService.js';
import * as agents from '../services/agentService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { unprocessable } from '../utils/errors.js';
import { config } from '../config/env.js';
import { MIN_REPORT_INTERVAL_SEC, MAX_REPORT_INTERVAL_SEC } from '../config/defaults.js';
import { logger } from '../utils/logger.js';

const UID_RE = /^[A-Za-z0-9_-]{16,128}$/;

function validated(check) {
  try {
    return check();
  } catch (err) {
    throw err instanceof SampleError ? unprocessable(err.message) : err;
  }
}

export const enroll = asyncHandler(async (req, res) => {
  const body = req.body || {};
  if (typeof body.code !== 'string' || !body.code.trim()) throw unprocessable('An enrollment code is required');
  if (typeof body.deviceUid !== 'string' || !UID_RE.test(body.deviceUid)) throw unprocessable('deviceUid is missing or malformed');
  const hardware = validated(() => validateHardware(body.hardware));

  const { workstation, token } = await agents.enrollAgent({
    code: body.code,
    deviceUid: body.deviceUid,
    hardware,
    agentVersion: body.agentVersion,
    name: typeof body.name === 'string' ? body.name.trim() : ''
  });
  logger.info(`Agent enrolled: ${workstation.workstationId} (${workstation.name})`);
  res.status(201).json({
    ok: true,
    data: {
      workstationId: workstation.workstationId,
      token,
      name: workstation.name,
      lab: workstation.lab,
      intervalSeconds: workstation.reportingIntervalSec
    }
  });
});

export const telemetry = asyncHandler(async (req, res) => {
  const samples = validated(() => validateBatch(req.body, { maxAgeMs: config.telemetryRetentionDays * 86400e3 }));
  await agents.noteAgentVersion(req.workstation, req.get('x-agent-version'));
  const result = await ingestBatch(req.workstation, samples);
  res.status(202).json({ ok: true, stored: result.stored, skipped: result.skipped, intervalSeconds: result.intervalSec });
});

export const reportErrors = asyncHandler(async (req, res) => {
  const list = Array.isArray(req.body?.errors) ? req.body.errors.slice(0, 10) : [];
  if (!list.length) throw unprocessable('errors must be a non-empty list');
  const last = list[list.length - 1] || {};
  await agents.recordAgentError(req.workstation, {
    code: String(last.code || 'agent_error').slice(0, 60),
    message: String(last.message || '').slice(0, 300)
  });
  res.status(202).json({ ok: true });
});

export const shutdown = asyncHandler(async (req, res) => {
  await agents.recordShutdown(req.workstation);
  res.json({ ok: true });
});

export const agentConfig = asyncHandler(async (req, res) => {
  res.json({
    ok: true,
    data: {
      name: req.workstation.name,
      intervalSeconds: req.workstation.reportingIntervalSec,
      minIntervalSeconds: MIN_REPORT_INTERVAL_SEC,
      maxIntervalSeconds: MAX_REPORT_INTERVAL_SEC
    }
  });
});
