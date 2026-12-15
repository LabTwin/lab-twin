import { Router } from 'express';
import { dashboard, fleetHistory } from '../controllers/analytics.controller.js';
import { requireAuth } from '../middleware/auth.js';

const r = Router();
r.use(requireAuth);
r.get('/dashboard', dashboard);
r.get('/fleet', fleetHistory);
export default r;
