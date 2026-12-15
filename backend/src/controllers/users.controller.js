import { ROLES } from '../config/defaults.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { oneOf } from '../middleware/validate.js';
import * as users from '../services/userService.js';

export const listUsers = asyncHandler(async (_req, res) => {
  const rows = await users.listUsers();
  res.json({ ok: true, data: rows.map((u) => u.toPublic()) });
});

export const listTechnicians = asyncHandler(async (_req, res) => {
  const rows = await users.listTechnicians();
  res.json({ ok: true, data: rows.map((u) => ({ id: String(u._id), name: u.name, role: u.role })) });
});

export const updateUser = asyncHandler(async (req, res) => {
  const role = oneOf(req.body, 'role', ROLES);
  const active = typeof req.body?.active === 'boolean' ? req.body.active : undefined;
  const user = await users.changeAccess(req.user.id, req.params.id, { role, active });
  res.json({ ok: true, data: user.toPublic() });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const temporaryPassword = await users.issueTemporaryPassword(req.user.id, req.params.id);
  res.json({ ok: true, data: { temporaryPassword } });
});
