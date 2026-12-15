import { Router } from 'express';
import * as c from '../controllers/maintenance.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const r = Router();
r.use(requireAuth);
r.get('/', c.listMaintenance);
r.post('/', requireRole('technician'), c.createMaintenance);
r.patch('/:id', requireRole('technician'), c.updateMaintenance);
export default r;
