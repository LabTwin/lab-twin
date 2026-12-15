import { serializeAlert } from '../services/serializers.js';
import * as alerts from '../services/alertService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { unprocessable } from '../utils/errors.js';
import { SEVERITIES } from '../config/defaults.js';

export const listAlerts = asyncHandler(async (req, res) => {
  const { severity } = req.query;
  if (severity && !SEVERITIES.includes(severity)) throw unprocessable(`severity must be one of: ${SEVERITIES.join(', ')}`);
  const rows = await alerts.listAlerts(req.query);
  res.json({ ok: true, data: rows.map(serializeAlert) });
});

export const alertSummary = asyncHandler(async (_req, res) => {
  const by = await alerts.openAlertCounts();
  const open = Object.values(by).reduce((sum, n) => sum + n, 0);
  res.json({ ok: true, data: { open, critical: by.critical || 0, warning: by.warning || 0, info: by.info || 0 } });
});

export const acknowledgeAlert = asyncHandler(async (req, res) => {
  res.json({ ok: true, data: serializeAlert(await alerts.acknowledgeAlert(req.params.id, req.user)) });
});

export const resolveAlert = asyncHandler(async (req, res) => {
  res.json({ ok: true, data: serializeAlert(await alerts.resolveAlertManually(req.params.id, req.user)) });
});
