import mongoose from 'mongoose';
import { DEFAULT_REPORT_INTERVAL_SEC } from '../config/defaults.js';

const { Schema } = mongoose;

const workstationSchema = new Schema(
  {
    workstationId: { type: String, required: true, unique: true },
    deviceUid: { type: String },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    lab: { type: String, trim: true, maxlength: 80, default: 'Unassigned' },
    notes: { type: String, maxlength: 500, default: '' },
    isDemo: { type: Boolean, default: false, index: true },

    hardware: {
      hostname: String,
      os: String,
      osVersion: String,
      arch: String,
      cpuModel: String,
      physicalCores: Number,
      logicalCores: Number,
      cpuMaxMhz: Number,
      ramTotalBytes: Number,
      isLaptop: { type: Boolean, default: false },
      manufacturer: String,
      model: String,
      disks: [String],
      interfaces: [{ _id: false, name: String, isUp: Boolean, speedMbps: Number, mac: String }]
    },
    agentVersion: String,
    tokenHash: { type: String, select: false },
    tokenIssuedAt: Date,
    reportingIntervalSec: { type: Number, default: DEFAULT_REPORT_INTERVAL_SEC },

    connection: {
      lastSyncAt: Date,
      lastSampleAt: Date,
      lastBootAt: Date,
      lastShutdownAt: Date,
      shutdownGraceful: { type: Boolean, default: false }
    },
    agentError: { lastAt: Date, code: String, message: String },

    latest: { type: Schema.Types.Mixed, default: null },
    latestSmart: { type: Schema.Types.Mixed, default: null },
    health: {
      score: { type: Number, default: null },
      status: { type: String, enum: ['healthy', 'watch', 'warning', 'critical', null], default: null },
      reasons: [String],
      updatedAt: Date
    }
  },
  { timestamps: true }
);

// Partial indexes let many records have no token yet while real tokens stay unique.
workstationSchema.index({ deviceUid: 1 }, { unique: true, partialFilterExpression: { deviceUid: { $type: 'string' } } });
workstationSchema.index({ tokenHash: 1 }, { unique: true, partialFilterExpression: { tokenHash: { $type: 'string' } } });

export const Workstation = mongoose.model('Workstation', workstationSchema, 'workstations');
