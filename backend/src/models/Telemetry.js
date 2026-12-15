import mongoose from 'mongoose';
import { config } from '../config/env.js';

const { Schema } = mongoose;
const sensor = { status: String, detail: String };

const telemetrySchema = new Schema(
  {
    ts: { type: Date, required: true },
    meta: { workstationId: { type: String, required: true } },
    cpu: { percent: Number, freqMhz: Number },
    ram: { percent: Number, usedBytes: Number, availableBytes: Number },
    swap: { percent: Number },
    disk: { percent: Number, readBps: Number, writeBps: Number, worstMount: String, worstPercent: Number },
    net: { sentBps: Number, recvBps: Number },
    temp: { ...sensor, maxC: Number },
    fan: { ...sensor, rpmMax: Number },
    battery: { ...sensor, percent: Number, plugged: Boolean, healthPercent: Number },
    smart: { type: Schema.Types.Mixed },
    uptimeSec: Number,
    health: Number
  },
  {
    // Time-series collection (MongoDB 6.0+): compact storage and fast range queries for sensor data.
    timeseries: { timeField: 'ts', metaField: 'meta', granularity: 'minutes' },
    expireAfterSeconds: config.telemetryRetentionDays * 86400,
    versionKey: false
  }
);

telemetrySchema.index({ 'meta.workstationId': 1, ts: -1 });

export const Telemetry = mongoose.model('Telemetry', telemetrySchema, 'telemetry');
