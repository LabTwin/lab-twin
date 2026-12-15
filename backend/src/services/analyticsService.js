import { Workstation, Telemetry, Alert, Maintenance } from '../models/index.js';
import { getSettings } from './settingsService.js';
import { serializeWorkstation, serializeAlert, serializeMaintenance } from './serializers.js';
import { unprocessable } from '../utils/errors.js';
import { rangeSeconds, bucketMs, RANGE_KEYS } from '../utils/time.js';

// Fleet charts aggregate every machine's telemetry; a minute of caching keeps polling cheap.
const FLEET_CACHE_MS = 60_000;
const fleetCache = new Map();

const round = (value) => (value === null || value === undefined ? null : Math.round(value * 10) / 10);

export async function dashboardSummary() {
  const settings = await getSettings();
  const rows = await Workstation.find({ isDemo: false }).sort({ name: 1 }).lean();
  const list = rows.map((w) => serializeWorkstation(w, settings.thresholds));

  const count = (state) => list.filter((w) => w.connection.state === state).length;
  const scored = list.filter((w) => w.health.score !== null && ['online', 'disconnected', 'offline'].includes(w.connection.state));
  const [alertRows, recentAlerts, recentMaintenance, scheduled] = await Promise.all([
    Alert.aggregate([{ $match: { open: true } }, { $group: { _id: '$severity', n: { $sum: 1 } } }]),
    Alert.find({ open: true }).sort({ raisedAt: -1 }).limit(5),
    Maintenance.find({ status: 'completed' }).sort({ completedAt: -1 }).limit(5),
    Maintenance.countDocuments({ status: 'scheduled' })
  ]);
  const alerts = Object.fromEntries(alertRows.map((r) => [r._id, r.n]));

  return {
    totals: {
      registered: list.length,
      online: count('online'),
      offline: count('offline'),
      disconnected: count('disconnected'),
      waiting: count('waiting'),
      needAttention: list.filter((w) => ['warning', 'critical'].includes(w.health.status)).length,
      criticalAlerts: alerts.critical || 0,
      openAlerts: alertRows.reduce((s, r) => s + r.n, 0),
      scheduledMaintenance: scheduled
    },
    labHealth: scored.length ? Math.round(scored.reduce((s, w) => s + w.health.score, 0) / scored.length) : null,
    latestReadings: list
      .filter((w) => w.latest)
      .sort((a, b) => new Date(b.connection.lastSyncAt) - new Date(a.connection.lastSyncAt))
      .slice(0, 8)
      .map((w) => ({
        id: w.id,
        name: w.name,
        state: w.connection.state,
        at: w.connection.lastSampleAt,
        cpu: w.latest.cpu?.percent ?? null,
        ram: w.latest.ram?.percent ?? null,
        disk: w.latest.disk?.percent ?? null,
        tempC: w.latest.temperature?.status === 'available' ? w.latest.temperature.maxC : null,
        tempStatus: w.latest.temperature?.status || 'unavailable'
      })),
    recentAlerts: recentAlerts.map(serializeAlert),
    recentMaintenance: recentMaintenance.map(serializeMaintenance)
  };
}

export async function fleetHistory(rangeKey = '24h') {
  const seconds = rangeSeconds(rangeKey);
  if (!seconds) throw unprocessable(`range must be one of: ${RANGE_KEYS.join(', ')}`);
  const cached = fleetCache.get(rangeKey);
  if (cached && Date.now() - cached.at < FLEET_CACHE_MS) return cached.data;

  const size = bucketMs(seconds, 200, 60);
  const rows = await Telemetry.aggregate([
    { $match: { ts: { $gte: new Date(Date.now() - seconds * 1000) } } },
    {
      $group: {
        _id: { $subtract: [{ $toLong: '$ts' }, { $mod: [{ $toLong: '$ts' }, size] }] },
        cpu: { $avg: '$cpu.percent' },
        ram: { $avg: '$ram.percent' },
        disk: { $avg: '$disk.percent' },
        temp: { $avg: '$temp.maxC' },
        netSent: { $avg: '$net.sentBps' },
        netRecv: { $avg: '$net.recvBps' },
        health: { $avg: '$health' },
        machines: { $addToSet: '$meta.workstationId' }
      }
    },
    { $sort: { _id: 1 } }
  ]);
  const data = {
    range: rangeKey,
    bucketSeconds: size / 1000,
    points: rows.map((r) => ({
      ts: r._id,
      cpu: round(r.cpu),
      ram: round(r.ram),
      disk: round(r.disk),
      temp: round(r.temp),
      netSent: round(r.netSent),
      netRecv: round(r.netRecv),
      health: round(r.health),
      machines: r.machines.length
    }))
  };
  fleetCache.set(rangeKey, { at: Date.now(), data });
  return data;
}
