import mongoose from 'mongoose';
import { DEFAULT_REPORT_INTERVAL_SEC } from '../config/defaults.js';

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true },
    thresholds: { type: mongoose.Schema.Types.Mixed, default: {} },
    notifyEmails: { type: [String], default: [] },
    emailEnabled: { type: Boolean, default: true },
    defaultIntervalSec: { type: Number, default: DEFAULT_REPORT_INTERVAL_SEC }
  },
  { timestamps: true }
);

export const Settings = mongoose.model('Settings', settingsSchema, 'settings');
