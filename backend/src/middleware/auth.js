import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { User, Workstation } from '../models/index.js';
import { sha256 } from '../utils/security.js';
import { unauthorized, forbidden } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const ROLE_RANK = { viewer: 0, technician: 1, admin: 2 };
export const SESSION_COOKIE = 'labtwin_session';
export const CLIENT_HEADER = 'x-labtwin-client';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function signToken(user) {
  return jwt.sign({ sub: String(user._id), v: user.tokenVersion }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
    algorithm: 'HS256'
  });
}

// HttpOnly keeps scripts away from the session; SameSite=Strict keeps other sites from sending it.
const cookieOptions = (req) => ({ httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/api' });

export function startSession(req, res, user) {
  const token = signToken(user);
  res.cookie(SESSION_COOKIE, token, cookieOptions(req));
  return token;
}

export const endSession = (req, res) => res.clearCookie(SESSION_COOKIE, cookieOptions(req));

const bearer = (req) => {
  const header = req.get('authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : null;
};

function sessionCookie(req) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === SESSION_COOKIE) {
      try {
        return decodeURIComponent(part.slice(at + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

function readCredentials(req) {
  const header = bearer(req);
  return header ? { token: header, viaCookie: false } : { token: sessionCookie(req), viaCookie: true };
}

async function loadSessionUser(token) {
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw unauthorized('Session expired or invalid');
  }
  const user = await User.findById(payload.sub);
  if (!user || !user.active || user.tokenVersion !== payload.v) throw unauthorized('Session expired or invalid');
  return user;
}

function authenticate({ allowPasswordChangePending }) {
  return asyncHandler(async (req, _res, next) => {
    const { token, viaCookie } = readCredentials(req);
    if (!token) throw unauthorized();
    // A browser cannot attach this header to a cross-site request, so it shows the call came from our own pages.
    if (viaCookie && !SAFE_METHODS.has(req.method) && req.get(CLIENT_HEADER) !== 'web') {
      throw forbidden('This request did not come from the LabTwin web app');
    }

    const user = await loadSessionUser(token);
    if (user.mustChangePassword && !allowPasswordChangePending) {
      throw forbidden('Set a new password before continuing', 'PASSWORD_CHANGE_REQUIRED');
    }
    req.user = { id: String(user._id), name: user.name, email: user.email, role: user.role };
    next();
  });
}

export const requireAuth = authenticate({ allowPasswordChangePending: false });
export const requireSession = authenticate({ allowPasswordChangePending: true });

export const requireRole = (minimum) => (req, _res, next) => {
  if (!req.user || ROLE_RANK[req.user.role] < ROLE_RANK[minimum]) return next(forbidden(`This action needs the ${minimum} role`));
  next();
};

export const requireAgent = asyncHandler(async (req, _res, next) => {
  const token = bearer(req);
  if (!token || !token.startsWith('ltd_')) throw unauthorized('Agent token required');
  const ws = await Workstation.findOne({ tokenHash: sha256(token) }).select('+tokenHash');
  if (!ws) throw unauthorized('Agent token is invalid or revoked. Enroll this computer again.');
  req.workstation = ws;
  next();
});
