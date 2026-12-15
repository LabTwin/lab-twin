import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['alert', 'maintenance_reminder', 'test'], required: true },
    workstationId: String,
    alertId: String,
    rule: String,
    to: [String],
    subject: String,
    status: { type: String, enum: ['sent', 'failed', 'skipped'], required: true },
    error: String,
    sentAt: { type: Date, default: Date.now }
  },
  { timestamps: false }
);

notificationSchema.index({ workstationId: 1, rule: 1, sentAt: -1 });
notificationSchema.index({ sentAt: 1 }, { expireAfterSeconds: 90 * 86400 });

export const Notification = mongoose.model('Notification', notificationSchema, 'notifications');
