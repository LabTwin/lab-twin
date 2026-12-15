import { Router } from 'express';
import { register, login, logout, logoutEverywhere, changePassword, me } from '../controllers/auth.controller.js';
import { requireSession } from '../middleware/auth.js';
import { registerLimiter, loginIpLimiter, loginAccountLimiter, passwordLimiter } from '../middleware/rateLimits.js';

const r = Router();
r.post('/register', registerLimiter, register);
r.post('/login', loginIpLimiter, loginAccountLimiter, login);
r.post('/logout', logout);
r.post('/logout-all', requireSession, logoutEverywhere);
r.post('/password', requireSession, passwordLimiter, changePassword);
r.get('/me', requireSession, me);
export default r;
