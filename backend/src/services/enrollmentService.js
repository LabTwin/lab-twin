import { AgentEnrollment } from '../models/index.js';
import { newEnrollmentCode, hashCode } from '../utils/security.js';
import { notFound } from '../utils/errors.js';

export const describeEnrollment = (e) => ({
  id: String(e._id),
  note: e.note,
  lab: e.lab,
  maxUses: e.maxUses,
  uses: e.uses,
  expiresAt: e.expiresAt,
  revoked: e.revoked,
  active: !e.revoked && e.expiresAt > new Date() && e.uses < e.maxUses,
  createdBy: e.createdBy?.name || null,
  createdAt: e.createdAt
});

export async function createEnrollmentCode({ note, lab, maxUses, ttlHours }, actor) {
  const code = newEnrollmentCode();
  const enrollment = await AgentEnrollment.create({
    codeHash: hashCode(code),
    note,
    lab,
    maxUses,
    expiresAt: new Date(Date.now() + ttlHours * 3600e3),
    createdBy: { id: actor.id, name: actor.name }
  });
  return { enrollment, code };
}

export const listEnrollments = () => AgentEnrollment.find().sort({ createdAt: -1 }).limit(100);

export async function revokeEnrollment(id) {
  const enrollment = await AgentEnrollment.findById(id);
  if (!enrollment) throw notFound('Enrollment code not found');
  enrollment.revoked = true;
  await enrollment.save();
  return enrollment;
}

export function redeemEnrollment(code) {
  return AgentEnrollment.findOneAndUpdate(
    { codeHash: hashCode(code), revoked: false, expiresAt: { $gt: new Date() }, $expr: { $lt: ['$uses', '$maxUses'] } },
    { $inc: { uses: 1 } },
    { new: true }
  );
}

export const refundEnrollment = (id) => AgentEnrollment.updateOne({ _id: id }, { $inc: { uses: -1 } });
