import { startSession, endSession } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { unprocessable } from '../utils/errors.js';
import { str, EMAIL_RE } from '../middleware/validate.js';
import * as accounts from '../services/accountService.js';

function respondWithSession(req, res, user, status = 200) {
  const token = startSession(req, res, user);
  res.status(status).json({ ok: true, data: { token, user: user.toPublic() } });
}

const secret = (value) => (typeof value === 'string' ? value.slice(0, 256) : '');

export const register = asyncHandler(async (req, res) => {
  const name = str(req.body, 'name', { min: 2, max: 80, required: true });
  const email = str(req.body, 'email', { max: 160, required: true }).toLowerCase();
  if (!EMAIL_RE.test(email)) throw unprocessable('Enter a valid email address');
  const user = await accounts.registerAccount({ name, email, password: req.body?.password });
  respondWithSession(req, res, user, 201);
});

export const login = asyncHandler(async (req, res) => {
  const email = String(req.body?.email || '')
    .trim()
    .toLowerCase();
  const user = await accounts.authenticate(email, secret(req.body?.password));
  respondWithSession(req, res, user);
});

export const logout = (req, res) => {
  endSession(req, res);
  res.json({ ok: true, data: { signedOut: true } });
};

export const logoutEverywhere = asyncHandler(async (req, res) => {
  await accounts.revokeAllSessions(req.user.id);
  endSession(req, res);
  res.json({ ok: true, data: { signedOut: true } });
});

export const changePassword = asyncHandler(async (req, res) => {
  const user = await accounts.changeOwnPassword(req.user.id, secret(req.body?.currentPassword), req.body?.newPassword);
  respondWithSession(req, res, user);
});

export const me = asyncHandler(async (req, res) => {
  const user = await accounts.findAccount(req.user.id);
  res.json({ ok: true, data: user.toPublic() });
});
