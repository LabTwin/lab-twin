import { Router } from 'express';
import * as c from '../controllers/workstations.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const r = Router();
r.use(requireAuth);
r.get('/', c.listWorkstations);
r.get('/:id', c.getWorkstation);
r.get('/:id/telemetry', c.getTelemetry);
r.patch('/:id', requireRole('admin'), c.updateWorkstation);
r.delete('/:id', requireRole('admin'), c.deleteWorkstation);
r.post('/:id/revoke-token', requireRole('admin'), c.revokeAgentToken);
export default r;
