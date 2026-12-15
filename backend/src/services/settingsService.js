import { Settings } from '../models/index.js';
import { DEFAULT_THRESHOLDS, MIN_REPORT_INTERVAL_SEC, MAX_REPORT_INTERVAL_SEC } from '../config/defaults.js';
import { unprocessable } from '../utils/errors.js';

let cache = null;
let cachedAt = 0;
const TTL_MS = 15000;

const clone = (o) => JSON.parse(JSON.stringify(o));
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

export function mergeThresholds(base, over) {
  const out = clone(base);
  if (!isObj(over)) return out;
  for (const [group, values] of Object.entries(out)) {
    if (!isObj(over[group])) continue;
    for (const key of Object.keys(values)) {
      if (typeof over[group][key] === 'number' && Number.isFinite(over[group][key])) out[group][key] = over[group][key];
    }
  }
  return out;
}

// The alert engine keeps about 25 minutes of samples, so a longer sustain time could never trigger.
const MAX_SUSTAIN_SEC = 1200;

export function validateThresholds(t) {
  const problems = [];
  const between = (v, low, high) => typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high;
  const pair = (label, warn, crit, low, high, unit) => {
    if (!(between(warn, low, high) && between(crit, low, high) && warn < crit))
      problems.push(`${label}: warning must be below critical, both within ${low}-${high}${unit}`);
  };

  pair('cpu', t.cpu.warnPercent, t.cpu.critPercent, 1, 100, '%');
  pair('ram', t.ram.warnPercent, t.ram.critPercent, 1, 100, '%');
  pair('disk', t.disk.warnPercent, t.disk.critPercent, 1, 100, '%');
  pair('temperature', t.temp.warnC, t.temp.critC, 30, 150, ' °C');

  const sustain = {
    'cpu warning sustain': t.cpu.warnSustainSec,
    'cpu critical sustain': t.cpu.critSustainSec,
    'ram sustain': t.ram.sustainSec,
    'temperature warning sustain': t.temp.warnSustainSec,
    'temperature critical sustain': t.temp.critSustainSec
  };
  for (const [name, value] of Object.entries(sustain)) {
    if (!between(value, 0, MAX_SUSTAIN_SEC)) problems.push(`${name} must be 0-${MAX_SUSTAIN_SEC} seconds`);
  }

  if (!(
    between(t.battery.warnHealthPercent, 1, 100) &&
    between(t.battery.critHealthPercent, 1, 100) &&
    t.battery.critHealthPercent < t.battery.warnHealthPercent
  )) {
    problems.push('battery: the critical health level must be below the warning level, both within 1-100%');
  }
  if (!between(t.uptime.infoDays, 1, 3650)) problems.push('uptime: restart suggestion must be 1-3650 days');
  if (!between(t.connection.graceMultiplier, 2, 20)) problems.push('connection: grace multiplier must be 2-20');
  if (!between(t.connection.minGraceSec, 30, 7200)) problems.push('connection: minimum grace must be 30-7200 seconds');
  if (!between(t.agentError.clearAfterSec, 60, 86400)) problems.push('agent errors: clear-after must be 60-86400 seconds');

  const smart = t.smart;
  for (const [name, value] of Object.entries(smart)) {
    if (!between(value, 0, 100000)) problems.push(`smart ${name} must be a non-negative number`);
  }
  if (smart.reallocatedWarn > smart.reallocatedCrit) problems.push('smart: reallocated warning must not exceed critical');
  if (smart.pendingWarn > smart.pendingCrit) problems.push('smart: pending warning must not exceed critical');
  if (smart.nvmeWearWarn > smart.nvmeWearCrit) problems.push('smart: NVMe wear warning must not exceed critical');

  if (problems.length) throw unprocessable('Invalid thresholds', problems);
}

async function loadDoc() {
  return (
    (await Settings.findOne({ key: 'global' }).lean()) || { thresholds: {}, notifyEmails: [], emailEnabled: true, defaultIntervalSec: 60 }
  );
}

export async function getSettings({ fresh = false } = {}) {
  if (!fresh && cache && Date.now() - cachedAt < TTL_MS) return cache;
  const doc = await loadDoc();
  cache = {
    thresholds: mergeThresholds(DEFAULT_THRESHOLDS, doc.thresholds),
    notifyEmails: doc.notifyEmails || [],
    emailEnabled: doc.emailEnabled !== false,
    defaultIntervalSec: doc.defaultIntervalSec || 60
  };
  cachedAt = Date.now();
  return cache;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function updateSettings(body) {
  const current = await getSettings({ fresh: true });
  const next = {
    thresholds: current.thresholds,
    notifyEmails: current.notifyEmails,
    emailEnabled: current.emailEnabled,
    defaultIntervalSec: current.defaultIntervalSec
  };
  if (body.thresholds !== undefined) {
    if (!isObj(body.thresholds)) throw unprocessable('thresholds must be an object');
    next.thresholds = mergeThresholds(current.thresholds, body.thresholds);
    validateThresholds(next.thresholds);
  }
  if (body.notifyEmails !== undefined) {
    if (!Array.isArray(body.notifyEmails) || body.notifyEmails.length > 20)
      throw unprocessable('notifyEmails must be a list of at most 20 addresses');
    const emails = [...new Set(body.notifyEmails.map((e) => String(e).trim().toLowerCase()))];
    const bad = emails.filter((e) => !EMAIL_RE.test(e));
    if (bad.length) throw unprocessable('Invalid email address', bad);
    next.notifyEmails = emails;
  }
  if (body.emailEnabled !== undefined) {
    if (typeof body.emailEnabled !== 'boolean') throw unprocessable('emailEnabled must be true or false');
    next.emailEnabled = body.emailEnabled;
  }
  if (body.defaultIntervalSec !== undefined) {
    const n = Number(body.defaultIntervalSec);
    if (!Number.isInteger(n) || n < MIN_REPORT_INTERVAL_SEC || n > MAX_REPORT_INTERVAL_SEC) {
      throw unprocessable(`defaultIntervalSec must be a whole number between ${MIN_REPORT_INTERVAL_SEC} and ${MAX_REPORT_INTERVAL_SEC}`);
    }
    next.defaultIntervalSec = n;
  }
  await Settings.findOneAndUpdate({ key: 'global' }, { $set: next }, { upsert: true, new: true, setDefaultsOnInsert: true });
  cache = null;
  return getSettings({ fresh: true });
}

export const resetSettingsCache = () => {
  cache = null;
};
