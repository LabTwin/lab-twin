import rateLimit from 'express-rate-limit';
import { config } from '../config/env.js';

const make = (windowMs, limit, message, extra = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { ok: false, message },
    ...extra
  });

const emailOf = (req) =>
  String(req.body?.email || '')
    .trim()
    .toLowerCase()
    .slice(0, 160);

// Agents in one lab usually share a NAT address, so they are limited per computer below instead of per address.
export const apiLimiter = make(60_000, 600, 'Too many requests. Slow down and try again shortly.', {
  skip: (req) => req.path.startsWith('/agent/')
});
export const agentIpLimiter = make(60_000, 6000, 'Too many agent requests from this address.');
export const registerLimiter = make(
  60 * 60_000,
  config.registrationLimitPerHour,
  'Too many accounts were created from this address. Try again later.',
  { skipFailedRequests: true }
);
export const loginIpLimiter = make(15 * 60_000, 40, 'Too many failed sign-in attempts. Try again in a few minutes.', {
  skipSuccessfulRequests: true
});
// Keyed by address and account, so one attacker cannot lock someone else out.
export const loginAccountLimiter = make(15 * 60_000, 8, 'Too many failed attempts for this account. Try again in 15 minutes.', {
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${req.ip}|${emailOf(req)}`
});
export const passwordLimiter = make(15 * 60_000, 10, 'Too many password change attempts. Try again later.', {
  keyGenerator: (req) => req.user?.id || req.ip
});
export const enrollLimiter = make(10 * 60_000, 30, 'Too many enrollment attempts. Try again in a few minutes.', {
  skipSuccessfulRequests: true
});
export const telemetryLimiter = make(60_000, 300, 'Telemetry rate limit exceeded.', {
  keyGenerator: (req) => req.workstation.workstationId
});
