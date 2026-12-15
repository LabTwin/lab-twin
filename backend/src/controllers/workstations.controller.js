import { getSettings } from '../services/settingsService.js';
import { serializeWorkstation } from '../services/serializers.js';
import * as stations from '../services/workstationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { str, int } from '../middleware/validate.js';
import { MIN_REPORT_INTERVAL_SEC, MAX_REPORT_INTERVAL_SEC } from '../config/defaults.js';

async function respondWith(res, workstation) {
  const settings = await getSettings();
  res.json({ ok: true, data: serializeWorkstation(workstation, settings.thresholds) });
}

export const listWorkstations = asyncHandler(async (req, res) => {
  const [rows, settings] = await Promise.all([stations.listWorkstations(req.query.demo), getSettings()]);
  res.json({ ok: true, data: rows.map((w) => serializeWorkstation(w, settings.thresholds)) });
});

export const getWorkstation = asyncHandler(async (req, res) => {
  respondWith(res, await stations.findWorkstation(req.params.id));
});

export const updateWorkstation = asyncHandler(async (req, res) => {
  const workstation = await stations.findWorkstation(req.params.id);
  await stations.updateWorkstation(workstation, {
    name: str(req.body, 'name', { min: 1, max: 80 }),
    lab: str(req.body, 'lab', { max: 80, allowEmpty: true }),
    notes: str(req.body, 'notes', { max: 500, allowEmpty: true }),
    reportingIntervalSec: int(req.body, 'reportingIntervalSec', { min: MIN_REPORT_INTERVAL_SEC, max: MAX_REPORT_INTERVAL_SEC })
  });
  respondWith(res, workstation);
});

export const deleteWorkstation = asyncHandler(async (req, res) => {
  const workstation = await stations.findWorkstation(req.params.id);
  await stations.deleteWorkstation(workstation);
  res.json({ ok: true, data: { deleted: workstation.workstationId } });
});

export const revokeAgentToken = asyncHandler(async (req, res) => {
  const workstation = await stations.findWorkstation(req.params.id);
  await stations.revokeAgentToken(workstation);
  res.json({ ok: true, data: { revoked: workstation.workstationId } });
});

export const getTelemetry = asyncHandler(async (req, res) => {
  const workstation = await stations.findWorkstation(req.params.id);
  res.json({ ok: true, data: await stations.telemetryHistory(workstation, req.query.range || '24h') });
});
