import { Router } from 'express';
import * as c from '../controllers/settings.controller.js';
import { predictionStatus } from '../controllers/predictions.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const r = Router();
r.get('/settings', requireAuth, c.getSettingsHandler);
r.put('/settings', requireAuth, requireRole('admin'), c.putSettingsHandler);
r.get('/notifications', requireAuth, requireRole('technician'), c.listNotifications);
r.post('/notifications/test', requireAuth, requireRole('admin'), c.testNotification);
r.get('/predictions', requireAuth, predictionStatus);
export default r;
