import { connectDb, disconnectDb } from '../src/config/db.js';
import { Workstation } from '../src/models/index.js';

await connectDb();
const result = await Workstation.deleteMany({ isDemo: true });
console.log(`Removed ${result.deletedCount} demo workstation(s).`);
await disconnectDb();
