import { Workstation, Telemetry, Alert, Maintenance } from '../models/index.js';
import { notFound, unprocessable } from '../utils/errors.js';
import { rangeSeconds, bucketMs, RANGE_KEYS } from '../utils/time.js';

const AVG = (path) => ({ $avg: path });
const round = (value) => (value === null || value === undefined ? null : Math.round(value * 10) / 10);

export async function findWorkstation(workstationId) {
  const workstation = await Workstation.findOne({ workstationId });
  if (!workstation) throw notFound('Workstation not found');
  return workstation;
}

export function listWorkstations(demoMode) {
  const mode = ['include', 'only'].includes(demoMode) ? demoMode : 'exclude';
  const filter = mode === 'only' ? { isDemo: true } : mode === 'include' ? {} : { isDemo: false };
  return Workstation.find(filter).sort({ name: 1 }).lean();
}

export async function updateWorkstation(workstation, { name, lab, notes, reportingIntervalSec }) {
  if (workstation.isDemo && reportingIntervalSec !== undefined) throw unprocessable('Demo workstations have no agent');
  if (name !== undefined) workstation.name = name;
  if (lab !== undefined) workstation.lab = lab || 'Unassigned';
  if (notes !== undefined) workstation.notes = notes;
  if (reportingIntervalSec !== undefined) workstation.reportingIntervalSec = reportingIntervalSec;
  return workstation.save();
}

export async function deleteWorkstation(workstation) {
  await Promise.all([
    Telemetry.deleteMany({ 'meta.workstationId': workstation.workstationId }),
    Alert.deleteMany({ workstationId: workstation.workstationId }),
    Maintenance.deleteMany({ workstationId: workstation.workstationId, status: { $in: ['recommended', 'dismissed', 'cancelled'] } })
  ]);
  await Workstation.deleteOne({ _id: workstation._id });
}

export const revokeAgentToken = (workstation) => Workstation.updateOne({ _id: workstation._id }, { $set: { tokenHash: null } });

export async function telemetryHistory(workstation, rangeKey = '24h') {
  const seconds = rangeSeconds(rangeKey);
  if (!seconds) throw unprocessable(`range must be one of: ${RANGE_KEYS.join(', ')}`);
  const size = bucketMs(seconds, 300, workstation.reportingIntervalSec);
  const rows = await Telemetry.aggregate([
    { $match: { 'meta.workstationId': workstation.workstationId, ts: { $gte: new Date(Date.now() - seconds * 1000) } } },
    {
      $group: {
        _id: { $subtract: [{ $toLong: '$ts' }, { $mod: [{ $toLong: '$ts' }, size] }] },
        cpu: AVG('$cpu.percent'),
        ram: AVG('$ram.percent'),
        swap: AVG('$swap.percent'),
        disk: AVG('$disk.percent'),
        diskRead: AVG('$disk.readBps'),
        diskWrite: AVG('$disk.writeBps'),
        netSent: AVG('$net.sentBps'),
        netRecv: AVG('$net.recvBps'),
        temp: AVG('$temp.maxC'),
        fan: AVG('$fan.rpmMax'),
        health: { $min: '$health' },
        samples: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);
  return {
    range: rangeKey,
    bucketSeconds: size / 1000,
    points: rows.map((r) => ({
      ts: r._id,
      cpu: round(r.cpu),
      ram: round(r.ram),
      swap: round(r.swap),
      disk: round(r.disk),
      diskRead: round(r.diskRead),
      diskWrite: round(r.diskWrite),
      netSent: round(r.netSent),
      netRecv: round(r.netRecv),
      temp: round(r.temp),
      fan: round(r.fan),
      health: r.health ?? null,
      samples: r.samples
    }))
  };
}
