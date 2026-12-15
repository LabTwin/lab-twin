import { connectDb, disconnectDb } from '../src/config/db.js';
import { Workstation } from '../src/models/index.js';

if (!process.argv.includes('--yes')) {
  console.error('This adds 2 clearly-labelled DEMO workstations. Re-run with --yes to confirm.');
  process.exit(1);
}

const sample = (cpu, ram, disk, tempC) => ({
  ts: 0,
  demo: true,
  cpu: { percent: cpu, freqMhz: 2400 },
  ram: { percent: ram, usedBytes: null, availableBytes: null },
  swap: { percent: null },
  disk: {
    percent: disk,
    readBps: null,
    writeBps: null,
    partitions: [{ mount: 'C:\\', fstype: 'NTFS', totalBytes: 512e9, usedBytes: null, freeBytes: null, percent: disk }]
  },
  net: { sentBps: null, recvBps: null },
  temperature:
    tempC === null
      ? { status: 'not_supported', detail: 'demo', maxC: null, sensors: [] }
      : { status: 'available', detail: 'demo', maxC: tempC, sensors: [] },
  fan: { status: 'not_supported', rpmMax: null },
  battery: { status: 'not_supported' },
  uptimeSec: 86400,
  bootTime: null
});

const DEMOS = [
  {
    workstationId: 'DEMO-A',
    name: 'DEMO - Example PC A',
    hostname: 'demo-pc-a',
    latest: sample(22, 41, 48, 52),
    health: { score: 100, status: 'healthy', reasons: [] }
  },
  {
    workstationId: 'DEMO-B',
    name: 'DEMO - Example PC B',
    hostname: 'demo-pc-b',
    latest: sample(35, 63, 91, null),
    health: { score: 60, status: 'warning', reasons: ['Example: disk space running low'] }
  }
];

await connectDb();
for (const d of DEMOS) {
  await Workstation.updateOne(
    { workstationId: d.workstationId },
    {
      $set: {
        workstationId: d.workstationId,
        name: d.name,
        lab: 'DEMO',
        isDemo: true,
        notes: 'Demonstration record. Not a real computer.',
        hardware: { hostname: d.hostname, os: 'Demo OS', cpuModel: 'Demo CPU', logicalCores: 4, ramTotalBytes: 8e9, isLaptop: false },
        latest: d.latest,
        health: { ...d.health, updatedAt: new Date() }
      }
    },
    { upsert: true }
  );
}
console.log('Added 2 DEMO workstations (DEMO-A, DEMO-B). Remove them with: npm run demo:clear');
await disconnectDb();
