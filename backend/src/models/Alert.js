import mongoose from 'mongoose';
import { SEVERITIES } from '../config/defaults.js';
import { config } from '../config/env.js';

const alertSchema = new mongoose.Schema(
  {
    workstationId: { type: String, required: true, index: true },
    workstationName: String,
    rule: { type: String, required: true },
    kind: { type: String, enum: ['rule', 'anomaly', 'ml'], default: 'rule' },
    severity: { type: String, enum: SEVERITIES, required: true },
    title: { type: String, required: true },
    message: { type: String, default: '' },
    metric: String,
    value: Number,
    status: { type: String, enum: ['active', 'acknowledged', 'resolved'], default: 'active', index: true },
    open: { type: Boolean, default: true },
    raisedAt: { type: Date, default: Date.now, index: true },
    acknowledgedAt: Date,
    acknowledgedBy: { id: String, name: String },
    resolvedAt: Date,
    resolvedBy: { id: String, name: String },
    autoResolved: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// At most one open alert per computer and rule.
alertSchema.index({ workstationId: 1, rule: 1 }, { unique: true, partialFilterExpression: { open: true } });
alertSchema.index({ resolvedAt: 1 }, { expireAfterSeconds: config.alertRetentionDays * 86400, partialFilterExpression: { open: false } });

export const Alert = mongoose.model('Alert', alertSchema, 'alerts');
