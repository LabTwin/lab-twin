import { serializeMaintenance } from '../services/serializers.js';
import * as maintenance from '../services/maintenanceService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { str, date, oneOf, objectId } from '../middleware/validate.js';

const PRIORITIES = ['low', 'normal', 'high'];

export const listMaintenance = asyncHandler(async (req, res) => {
  const rows = await maintenance.listMaintenance(req.query);
  res.json({ ok: true, data: rows.map(serializeMaintenance) });
});

export const createMaintenance = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const item = await maintenance.createManualRecord(
    {
      workstationId: body.workstationId,
      title: str(body, 'title', { min: 3, max: 160, required: true }),
      description: str(body, 'description', { max: 1000 }) || '',
      scheduledFor: date(body, 'scheduledFor'),
      priority: oneOf(body, 'priority', PRIORITIES) || 'normal',
      technicianId: objectId(body, 'technicianId')
    },
    req.user
  );
  res.status(201).json({ ok: true, data: serializeMaintenance(item) });
});

export const updateMaintenance = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const item = await maintenance.updateRecord(
    req.params.id,
    {
      title: str(body, 'title', { min: 3, max: 160 }),
      description: str(body, 'description', { max: 1000, allowEmpty: true }),
      scheduledFor: date(body, 'scheduledFor'),
      priority: oneOf(body, 'priority', PRIORITIES),
      completionNotes: str(body, 'completionNotes', { max: 1000, allowEmpty: true }),
      status: oneOf(body, 'status', maintenance.MAINTENANCE_STATUSES),
      technicianId: body.technicianId === undefined ? undefined : (objectId(body, 'technicianId') ?? null)
    },
    req.user
  );
  res.json({ ok: true, data: serializeMaintenance(item) });
});
