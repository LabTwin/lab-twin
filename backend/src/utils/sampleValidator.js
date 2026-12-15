import { SENSOR_STATUSES } from '../config/defaults.js';

export class SampleError extends Error {}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

function percent(v, name, nullable = false) {
  if ((v === null || v === undefined) && nullable) return null;
  if (!isNum(v) || v < 0 || v > 100) throw new SampleError(`${name} must be a number between 0 and 100`);
  return round(v, 1);
}
function nonNegative(v, name, nullable = true, max = 1e15) {
  if ((v === null || v === undefined) && nullable) return null;
  if (!isNum(v) || v < 0 || v > max) throw new SampleError(`${name} must be a non-negative number`);
  return Math.round(v);
}
const text = (v, max) => (v === null || v === undefined || v === '' ? null : String(v).slice(0, max));
const obj = (v, name) => {
  if (v === null || v === undefined) return {};
  if (typeof v !== 'object' || Array.isArray(v)) throw new SampleError(`${name} must be an object`);
  return v;
};

function status(raw, name) {
  const value = raw === undefined || raw === null ? 'unavailable' : raw;
  if (!SENSOR_STATUSES.includes(value)) {
    throw new SampleError(`${name}.status must be one of: ${SENSOR_STATUSES.join(', ')}`);
  }
  return value;
}

function temperature(raw) {
  const t = obj(raw, 'temperature');
  const st = status(t.status, 'temperature');
  const out = { status: st, detail: text(t.detail, 120), maxC: null, sensors: [] };
  if (st !== 'available') return out;
  if (!isNum(t.maxC) || t.maxC < -30 || t.maxC > 150) {
    return { status: 'sensor_error', detail: 'reading missing or out of range', maxC: null, sensors: [] };
  }
  out.maxC = round(t.maxC, 1);
  if (Array.isArray(t.sensors)) {
    out.sensors = t.sensors
      .slice(0, 16)
      .filter((s) => s && isNum(s.c) && s.c > -30 && s.c < 150)
      .map((s) => ({ label: text(s.label, 40) || 'sensor', c: round(s.c, 1) }));
  }
  return out;
}

function fan(raw) {
  const f = obj(raw, 'fan');
  const st = status(f.status, 'fan');
  const out = { status: st, detail: text(f.detail, 120), rpmMax: null };
  if (st !== 'available') return out;
  if (!isNum(f.rpmMax) || f.rpmMax < 0 || f.rpmMax > 30000) {
    return { status: 'sensor_error', detail: 'reading missing or out of range', rpmMax: null };
  }
  out.rpmMax = Math.round(f.rpmMax);
  return out;
}

function battery(raw) {
  const b = obj(raw, 'battery');
  const st = status(b.status, 'battery');
  const out = { status: st, detail: text(b.detail, 120), percent: null, plugged: null, healthPercent: null };
  if (st !== 'available') return out;
  out.percent = percent(b.percent, 'battery.percent', true);
  out.plugged = typeof b.plugged === 'boolean' ? b.plugged : null;
  out.healthPercent = isNum(b.healthPercent) && b.healthPercent >= 0 && b.healthPercent <= 150 ? round(b.healthPercent, 1) : null;
  return out;
}

function smart(raw) {
  if (raw === undefined || raw === null) return null;
  const s = obj(raw, 'smart');
  const st = status(s.status, 'smart');
  const out = { status: st, detail: text(s.detail, 160) };
  if (st !== 'available') return out;
  out.passed = typeof s.passed === 'boolean' ? s.passed : null;
  for (const key of [
    'reallocated',
    'pending',
    'uncorrectable',
    'crcErrors',
    'powerOnHours',
    'nvmePercentUsed',
    'nvmeAvailableSpare',
    'nvmeCriticalWarning'
  ]) {
    out[key] = nonNegative(s[key], `smart.${key}`);
  }
  out.drives = Array.isArray(s.drives)
    ? s.drives
        .slice(0, 8)
        .map((d) => text(d, 80))
        .filter(Boolean)
    : [];
  return out;
}

function partitions(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 16).map((p, i) => {
    const q = obj(p, `disk.partitions[${i}]`);
    return {
      mount: text(q.mount, 64) || '?',
      fstype: text(q.fstype, 16),
      totalBytes: nonNegative(q.totalBytes, 'totalBytes'),
      usedBytes: nonNegative(q.usedBytes, 'usedBytes'),
      freeBytes: nonNegative(q.freeBytes, 'freeBytes'),
      percent: percent(q.percent, 'partition percent')
    };
  });
}

export function validateSample(raw, { now = Date.now(), maxAgeMs = 30 * 86400e3 } = {}) {
  const s = obj(raw, 'sample');
  if (!isNum(s.ts)) throw new SampleError('ts (epoch seconds) is required');
  const ts = Math.round(s.ts > 1e12 ? s.ts : s.ts * 1000);
  if (ts > now + 5 * 60e3) throw new SampleError('ts is in the future');
  if (ts < now - maxAgeMs) throw new SampleError('ts is older than the retention window');

  const cpu = obj(s.cpu, 'cpu'),
    ram = obj(s.ram, 'ram'),
    swap = obj(s.swap, 'swap');
  const disk = obj(s.disk, 'disk'),
    net = obj(s.net, 'net');

  return {
    ts,
    cpu: { percent: percent(cpu.percent, 'cpu.percent'), freqMhz: nonNegative(cpu.freqMhz, 'cpu.freqMhz', true, 20000) },
    ram: {
      percent: percent(ram.percent, 'ram.percent'),
      usedBytes: nonNegative(ram.usedBytes, 'ram.usedBytes'),
      availableBytes: nonNegative(ram.availableBytes, 'ram.availableBytes')
    },
    swap: {
      percent: percent(swap.percent, 'swap.percent', true),
      usedBytes: nonNegative(swap.usedBytes, 'swap.usedBytes'),
      totalBytes: nonNegative(swap.totalBytes, 'swap.totalBytes')
    },
    disk: {
      percent: percent(disk.percent, 'disk.percent', true),
      readBps: nonNegative(disk.readBps, 'disk.readBps'),
      writeBps: nonNegative(disk.writeBps, 'disk.writeBps'),
      partitions: partitions(disk.partitions)
    },
    net: { sentBps: nonNegative(net.sentBps, 'net.sentBps'), recvBps: nonNegative(net.recvBps, 'net.recvBps') },
    temperature: temperature(s.temperature),
    fan: fan(s.fan),
    battery: battery(s.battery),
    smart: smart(s.smart),
    uptimeSec: nonNegative(s.uptimeSec, 'uptimeSec', false, 1e10),
    bootTime: isNum(s.bootTime) ? Math.round(s.bootTime * 1000) : null
  };
}

export function validateBatch(body, options = {}, maxSamples = 200) {
  const samples = body && body.samples;
  if (!Array.isArray(samples) || samples.length === 0) throw new SampleError('samples must be a non-empty array');
  if (samples.length > maxSamples) throw new SampleError(`at most ${maxSamples} samples per request`);
  const out = samples.map((raw, i) => {
    try {
      return validateSample(raw, options);
    } catch (e) {
      if (e instanceof SampleError) throw new SampleError(`samples[${i}]: ${e.message}`);
      throw e;
    }
  });
  return out.sort((a, b) => a.ts - b.ts);
}

export function validateHardware(raw) {
  const h = obj(raw, 'hardware');
  const int = (v, max = 100000) => (isNum(v) && v >= 0 && v <= max ? Math.round(v) : null);
  return {
    hostname: text(h.hostname, 80) || 'unknown',
    os: text(h.os, 60),
    osVersion: text(h.osVersion, 120),
    arch: text(h.arch, 20),
    cpuModel: text(h.cpuModel, 120),
    physicalCores: int(h.physicalCores, 1024),
    logicalCores: int(h.logicalCores, 1024),
    cpuMaxMhz: int(h.cpuMaxMhz, 20000),
    ramTotalBytes: isNum(h.ramTotalBytes) && h.ramTotalBytes > 0 ? Math.round(h.ramTotalBytes) : null,
    isLaptop: h.isLaptop === true,
    manufacturer: text(h.manufacturer, 80),
    model: text(h.model, 80),
    disks: Array.isArray(h.disks)
      ? h.disks
          .slice(0, 8)
          .map((d) => text(d, 120))
          .filter(Boolean)
      : [],
    interfaces: Array.isArray(h.interfaces)
      ? h.interfaces.slice(0, 12).map((n) => ({
          name: text(n && n.name, 40),
          isUp: n && n.isUp === true,
          speedMbps: int(n && n.speedMbps, 1e6),
          mac: text(n && n.mac, 20)
        }))
      : []
  };
}
