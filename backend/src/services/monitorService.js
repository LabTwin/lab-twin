import { Workstation, Alert, Maintenance } from '../models/index.js';
import { computeConnection } from './connection.js';
import { disconnectedAlert, agentErrorAlert } from './alertEngine.js';
import { reconcileAlerts, refreshHealth } from './alertService.js';
import { getSettings } from './settingsService.js';
import { notifyMaintenanceReminder } from './emailService.js';
import { config } from '../config/env.js';
import { dbReady } from '../config/db.js';
import { logger } from '../utils/logger.js';

const MONITORED_RULES = ['disconnected', 'agent_error'];

let timer = null;
let running = false;

async function openMonitoredRules() {
  const rows = await Alert.find({ open: true, rule: { $in: MONITORED_RULES } })
    .select('workstationId rule')
    .lean();
  const byWorkstation = new Map();
  for (const { workstationId, rule } of rows) {
    if (!byWorkstation.has(workstationId)) byWorkstation.set(workstationId, new Set());
    byWorkstation.get(workstationId).add(rule);
  }
  return byWorkstation;
}

async function checkWorkstation(w, open, thresholds, now) {
  let changed = false;

  const state = computeConnection({
    now,
    lastSyncAt: w.connection.lastSyncAt,
    intervalSec: w.reportingIntervalSec,
    shutdownGraceful: w.connection.shutdownGraceful,
    thresholds
  });
  if (state === 'disconnected') {
    await reconcileAlerts(w, [disconnectedAlert(w.name, w.connection.lastSyncAt, now)], ['disconnected']);
    changed = true;
  } else if (open.has('disconnected')) {
    await reconcileAlerts(w, [], ['disconnected']);
    changed = true;
  }

  const errorAgeSec = w.agentError?.lastAt ? (now - new Date(w.agentError.lastAt).getTime()) / 1000 : null;
  if (errorAgeSec !== null && errorAgeSec <= thresholds.agentError.clearAfterSec) {
    await reconcileAlerts(w, [agentErrorAlert(w.agentError.code, w.agentError.message)], ['agent_error']);
    changed = true;
  } else if (open.has('agent_error')) {
    await reconcileAlerts(w, [], ['agent_error']);
    changed = true;
  }

  if (changed) await refreshHealth(w.workstationId);
}

async function sendMaintenanceReminders(now) {
  const dayMs = 24 * 3600e3;
  const due = await Maintenance.find({
    status: 'scheduled',
    scheduledFor: { $lte: new Date(now + dayMs), $gte: new Date(now - dayMs) },
    reminderSentAt: null
  });
  for (const item of due) {
    try {
      await notifyMaintenanceReminder(item);
      item.reminderSentAt = new Date();
      await item.save();
    } catch (err) {
      logger.warn(`maintenance reminder for ${item.workstationId} failed: ${err.message}`);
    }
  }
}

export async function monitorTick(now = Date.now()) {
  const { thresholds } = await getSettings();
  const [stations, open] = await Promise.all([
    Workstation.find({ isDemo: false, 'connection.lastSyncAt': { $ne: null } }),
    openMonitoredRules()
  ]);
  for (const w of stations) {
    try {
      await checkWorkstation(w, open.get(w.workstationId) || new Set(), thresholds, now);
    } catch (err) {
      logger.warn(`monitor check of ${w.workstationId} failed: ${err.message}`);
    }
  }
  await sendMaintenanceReminders(now);
}

export function startMonitor() {
  const run = async () => {
    if (running || !dbReady()) return;
    running = true;
    try {
      await monitorTick();
    } catch (err) {
      logger.error('monitor tick failed', err);
    } finally {
      running = false;
    }
  };
  timer = setInterval(run, config.monitorTickSec * 1000);
  timer.unref?.();
  logger.info(`Connection monitor running every ${config.monitorTickSec}s`);
}

export function stopMonitor() {
  if (timer) clearInterval(timer);
  timer = null;
}
