import mongoose from 'mongoose';

const maintenanceSchema = new mongoose.Schema(
  {
    workstationId: { type: String, required: true, index: true },
    workstationName: String,
    title: { type: String, required: true, maxlength: 160 },
    description: { type: String, default: '', maxlength: 1000 },
    status: {
      type: String,
      enum: ['recommended', 'scheduled', 'in_progress', 'completed', 'dismissed', 'cancelled'],
      default: 'recommended',
      index: true
    },
    source: { type: String, enum: ['rule', 'manual'], default: 'manual' },
    sourceRule: String,
    priority: { type: String, enum: ['low', 'normal', 'high'], default: 'normal' },
    scheduledFor: Date,
    technician: { id: String, name: String },
    completedAt: Date,
    completionNotes: { type: String, default: '', maxlength: 1000 },
    createdBy: { id: String, name: String },
    reminderSentAt: Date
  },
  { timestamps: true }
);

maintenanceSchema.index({ workstationId: 1, sourceRule: 1, status: 1 });

export const Maintenance = mongoose.model('Maintenance', maintenanceSchema, 'maintenance');
