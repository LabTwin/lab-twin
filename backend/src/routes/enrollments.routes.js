import { Router } from 'express';
import * as c from '../controllers/enrollments.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const r = Router();
r.use(requireAuth, requireRole('admin'));
r.get('/', c.listEnrollments);
r.post('/', c.createEnrollment);
r.delete('/:id', c.revokeEnrollment);
export default r;
