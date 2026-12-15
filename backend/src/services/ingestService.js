import { Workstation, Telemetry } from '../models/index.js';
import { evaluateSamples, worstPartition } from './alertEngine.js';
import { healthFromAlerts } from './health.js';
import { reconcileAlerts, refreshHealth } from './alertService.js';
import { getSettings } from './settingsService.js';
import { config } from '../config/env.js';

// How far back the alert engine looks; sustained-duration rules cannot be longer.
const WINDOW_SEC = 25 * 60;
const RULES_FROM_SAMPLES = [
  'cpu_high',
  'ram_high',
  'disk_space',
  'temp_high',
  'smart_failing',
  'smart_sectors',
  'nvme_wear',
  'battery_wear',
  'long_uptime'
];

export function toTelemetryDoc(sample, workstationId, health) {
  const worst = worstPartition(sample);
  const doc = {
    ts: new Date(sample.ts),
    meta: { workstationId },
    cpu: sample.cpu,
    ram: sample.ram,
    swap: { percent: sample.swap.percent },
    disk: {
      percent: sample.disk.percent,
      readBps: sample.disk.readBps,
      writeBps: sample.disk.writeBps,
      worstMount: worst?.mount,
      worstPercent: worst?.percent
    },
    net: sample.net,
    temp: { status: sample.temperature.status, detail: sample.temperature.detail, maxC: sample.temperature.maxC },
    fan: { status: sample.fan.status, detail: sample.fan.detail, rpmMax: sample.fan.rpmMax },
    battery: sample.battery,
    uptimeSec: sample.uptimeSec,
    health
  };
  if (sample.smart) doc.smart = sample.smart;
  return doc;
}

export async function ingestBatch(workstation, samples) {
  const settings = await getSettings();
  const t = settings.thresholds;
  const lastTs = workstation.connection?.lastSampleAt ? new Date(workstation.connection.lastSampleAt).getTime() : 0;
  // Anything at or before the last stored timestamp is a retry of an earlier upload.
  const fresh = samples.filter((s) => s.ts > lastTs);
  const skipped = samples.length - fresh.length;
  if (!fresh.length) {
    await Workstation.updateOne(
      { workstationId: workstation.workstationId },
      { $set: { 'connection.lastSyncAt': new Date(), 'connection.shutdownGraceful': false } }
    );
    return { stored: 0, skipped, intervalSec: workstation.reportingIntervalSec };
  }

  const since = new Date(fresh[0].ts - WINDOW_SEC * 1000);
  const history = await Telemetry.find({ 'meta.workstationId': workstation.workstationId, ts: { $gte: since } })
    .sort({ ts: 1 })
    .limit(400)
    .lean();
  const window = history.map(fromStored);

  let smartLatest = workstation.latestSmart || null;
  const docs = [];
  let lastAlerts = [];
  for (const s of fresh) {
    window.push(s);
    while (window.length > 1 && s.ts - window[0].ts > WINDOW_SEC * 1000) window.shift();
    if (s.smart) smartLatest = s.smart;
    lastAlerts = evaluateSamples(window, t, { smart: smartLatest });
    docs.push(toTelemetryDoc(s, workstation.workstationId, healthFromAlerts(lastAlerts).score));
  }
  await Telemetry.insertMany(docs, { ordered: true });

  const newest = fresh[fresh.length - 1];
  const set = {
    latest: newest,
    latestSmart: smartLatest,
    'connection.lastSyncAt': new Date(),
    'connection.lastSampleAt': new Date(newest.ts),
    'connection.shutdownGraceful': false
  };
  if (newest.bootTime) set['connection.lastBootAt'] = new Date(newest.bootTime);
  await Workstation.updateOne({ workstationId: workstation.workstationId }, { $set: set });
  await reconcileAlerts(workstation, lastAlerts, RULES_FROM_SAMPLES);
  await reconcileAlerts(workstation, [], ['disconnected']);
  await refreshHealth(workstation.workstationId);
  return { stored: docs.length, skipped, intervalSec: workstation.reportingIntervalSec };
}

export function fromStored(d) {
  return {
    ts: new Date(d.ts).getTime(),
    cpu: d.cpu || { percent: 0 },
    ram: d.ram || { percent: 0 },
    swap: d.swap || {},
    disk: {
      percent: d.disk?.percent ?? null,
      readBps: d.disk?.readBps,
      writeBps: d.disk?.writeBps,
      partitions: d.disk?.worstMount ? [{ mount: d.disk.worstMount, percent: d.disk.worstPercent }] : []
    },
    net: d.net || {},
    temperature: { status: d.temp?.status || 'unavailable', maxC: d.temp?.maxC ?? null, sensors: [] },
    fan: { status: d.fan?.status || 'unavailable', rpmMax: d.fan?.rpmMax ?? null },
    battery: d.battery || { status: 'unavailable' },
    smart: d.smart || null,
    uptimeSec: d.uptimeSec || 0
  };
}

export const ingestConfig = { WINDOW_SEC, retentionDays: config.telemetryRetentionDays };
