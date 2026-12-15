import { Router } from 'express';
import * as c from '../controllers/alerts.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const r = Router();
r.use(requireAuth);
r.get('/', c.listAlerts);
r.get('/summary', c.alertSummary);
r.patch('/:id/acknowledge', requireRole('technician'), c.acknowledgeAlert);
r.patch('/:id/resolve', requireRole('technician'), c.resolveAlert);
export default r;
