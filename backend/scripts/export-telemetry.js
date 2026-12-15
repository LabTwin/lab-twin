import fs from 'node:fs';
import path from 'node:path';
import { connectDb, disconnectDb } from '../src/config/db.js';
import { Telemetry, Maintenance, Workstation } from '../src/models/index.js';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, v, i, a) => (v.startsWith('--') ? [...acc, [v.slice(2), a[i + 1]]] : acc), [])
);
const out = args.out || 'telemetry.jsonl';
const days = Math.max(1, Number(args.days) || 30);

await connectDb();
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
const stream = fs.createWriteStream(out);
const real = new Set((await Workstation.find({ isDemo: false }).select('workstationId').lean()).map((w) => w.workstationId));
let rows = 0;
for await (const d of Telemetry.find({ ts: { $gte: new Date(Date.now() - days * 86400e3) } })
  .sort({ ts: 1 })
  .lean()
  .cursor()) {
  if (!real.has(d.meta.workstationId)) continue;
  stream.write(
    `${JSON.stringify({ kind: 'telemetry', workstationId: d.meta.workstationId, ts: d.ts, cpu: d.cpu?.percent, ram: d.ram?.percent, diskPct: d.disk?.percent, diskRead: d.disk?.readBps, diskWrite: d.disk?.writeBps, tempC: d.temp?.status === 'available' ? d.temp.maxC : null, uptimeSec: d.uptimeSec, smart: d.smart || null })}\n`
  );
  rows++;
}
for (const m of await Maintenance.find({ status: 'completed' }).lean()) {
  stream.write(
    `${JSON.stringify({ kind: 'maintenance', workstationId: m.workstationId, completedAt: m.completedAt, title: m.title, sourceRule: m.sourceRule || null, notes: m.completionNotes })}\n`
  );
}
stream.end();
console.log(`Wrote ${rows} telemetry rows to ${out}`);
await disconnectDb();
