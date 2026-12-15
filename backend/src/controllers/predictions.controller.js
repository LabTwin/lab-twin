import { mlStatus } from '../services/mlService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const predictionStatus = asyncHandler(async (_req, res) => {
  res.json({ ok: true, data: { ...mlStatus(), predictions: [] } });
});
