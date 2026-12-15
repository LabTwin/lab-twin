import { Router } from 'express';
import { listUsers, listTechnicians, updateUser, resetPassword } from '../controllers/users.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const r = Router();
r.use(requireAuth);
r.get('/technicians', requireRole('technician'), listTechnicians);
r.get('/', requireRole('admin'), listUsers);
r.patch('/:id', requireRole('admin'), updateUser);
r.post('/:id/reset-password', requireRole('admin'), resetPassword);
export default r;
