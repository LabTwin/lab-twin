import mongoose from 'mongoose';

const enrollmentSchema = new mongoose.Schema(
  {
    codeHash: { type: String, required: true, unique: true },
    note: { type: String, maxlength: 120, default: '' },
    lab: { type: String, maxlength: 80, default: 'Unassigned' },
    maxUses: { type: Number, default: 1, min: 1, max: 500 },
    uses: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
    revoked: { type: Boolean, default: false },
    createdBy: { id: String, name: String }
  },
  { timestamps: true }
);

enrollmentSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86400 });

export const AgentEnrollment = mongoose.model('AgentEnrollment', enrollmentSchema, 'agentEnrollments');
