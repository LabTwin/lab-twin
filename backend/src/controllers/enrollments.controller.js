import { asyncHandler } from '../utils/asyncHandler.js';
import { str, int } from '../middleware/validate.js';
import * as enrollments from '../services/enrollmentService.js';

export const createEnrollment = asyncHandler(async (req, res) => {
  const { enrollment, code } = await enrollments.createEnrollmentCode(
    {
      note: str(req.body, 'note', { max: 120 }) || '',
      lab: str(req.body, 'lab', { max: 80 }) || 'Unassigned',
      maxUses: int(req.body, 'maxUses', { min: 1, max: 500 }) ?? 1,
      ttlHours: int(req.body, 'ttlHours', { min: 1, max: 720 }) ?? 24
    },
    req.user
  );
  res.status(201).json({ ok: true, data: { ...enrollments.describeEnrollment(enrollment), code } });
});

export const listEnrollments = asyncHandler(async (_req, res) => {
  const rows = await enrollments.listEnrollments();
  res.json({ ok: true, data: rows.map(enrollments.describeEnrollment) });
});

export const revokeEnrollment = asyncHandler(async (req, res) => {
  const enrollment = await enrollments.revokeEnrollment(req.params.id);
  res.json({ ok: true, data: enrollments.describeEnrollment(enrollment) });
});
