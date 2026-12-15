import * as analytics from '../services/analyticsService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const dashboard = asyncHandler(async (_req, res) => {
  res.json({ ok: true, data: await analytics.dashboardSummary() });
});

export const fleetHistory = asyncHandler(async (req, res) => {
  res.json({ ok: true, data: await analytics.fleetHistory(req.query.range || '24h') });
});
