import { Maintenance, Workstation, User } from '../models/index.js';
import { notFound, unprocessable } from '../utils/errors.js';

export const MAINTENANCE_STATUSES = ['recommended', 'scheduled', 'in_progress', 'completed', 'dismissed', 'cancelled'];
const FINISHED = ['completed', 'dismissed', 'cancelled'];
const TRANSITIONS = {
  recommended: ['scheduled', 'dismissed'],
  scheduled: ['in_progress', 'completed', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  dismissed: [],
  cancelled: []
};

const PLAYBOOK = {
  temp_high: ['Inspect cooling', 'Check fans and heatsink for dust, reapply thermal paste if the machine stays hot.', 'high'],
  smart_failing: ['Back up and replace failing drive', 'The drive reports a SMART failure. Back up its data and replace it.', 'high'],
  smart_sectors: ['Check drive health', 'The drive is reporting bad sectors. Back up important data and plan a replacement.', 'high'],
  nvme_wear: ['Plan SSD replacement', 'The NVMe drive is near its rated endurance.', 'high'],
  disk_space: ['Free up disk space', 'Remove unused files or add storage before the disk fills up.', 'normal'],
  ram_high: ['Investigate memory usage', 'Find the memory-hungry application, or add RAM if the workload needs it.', 'normal'],
  cpu_high: ['Investigate sustained CPU load', 'Check for runaway processes or malware, or consider a faster machine.', 'normal'],
  battery_wear: ['Replace battery', 'The battery holds much less than its design capacity.', 'normal'],
  long_uptime: ['Restart workstation', 'Apply pending updates with a restart.', 'low']
};

async function technicianOf(id) {
  if (!id) return null;
  const user = await User.findOne({ _id: id, active: true, role: { $in: ['technician', 'admin'] } });
  if (!user) throw unprocessable('Technician must be an active technician or admin');
  return { id: String(user._id), name: user.name };
}

export function listMaintenance({ status, workstationId, limit }) {
  const filter = {};
  if (status) {
    if (!MAINTENANCE_STATUSES.includes(status)) throw unprocessable(`status must be one of: ${MAINTENANCE_STATUSES.join(', ')}`);
    filter.status = status;
  }
  if (workstationId) filter.workstationId = String(workstationId);
  return Maintenance.find(filter)
    .sort({ updatedAt: -1 })
    .limit(Math.min(Number(limit) || 200, 500))
    .lean();
}

export async function createManualRecord({ workstationId, title, description, priority, scheduledFor, technicianId }, actor) {
  const workstation = await Workstation.findOne({ workstationId: String(workstationId || '') });
  if (!workstation) throw notFound('Workstation not found');
  const technician = (await technicianOf(technicianId)) || undefined;
  return Maintenance.create({
    workstationId: workstation.workstationId,
    workstationName: workstation.name,
    title,
    description,
    priority,
    source: 'manual',
    status: scheduledFor ? 'scheduled' : 'recommended',
    scheduledFor,
    technician,
    createdBy: { id: actor.id, name: actor.name }
  });
}

export async function updateRecord(id, changes, actor) {
  const item = await Maintenance.findById(id);
  if (!item) throw notFound('Maintenance record not found');
  if (FINISHED.includes(item.status)) throw unprocessable(`A ${item.status} record can no longer be changed`);

  const { title, description, priority, scheduledFor, completionNotes, status, technicianId } = changes;
  if (title !== undefined) item.title = title;
  if (description !== undefined) item.description = description;
  if (priority !== undefined) item.priority = priority;
  if (scheduledFor !== undefined) {
    item.scheduledFor = scheduledFor;
    item.reminderSentAt = undefined;
  }
  if (technicianId !== undefined) item.technician = (await technicianOf(technicianId)) || undefined;

  if (status && status !== item.status) {
    if (!TRANSITIONS[item.status].includes(status)) throw unprocessable(`Cannot change status from ${item.status} to ${status}`);
    if (status === 'scheduled' && !item.scheduledFor) throw unprocessable('Pick a date before scheduling');
    if (status === 'completed') {
      item.completedAt = new Date();
      if (completionNotes !== undefined) item.completionNotes = completionNotes;
      if (!item.technician?.id) item.technician = { id: actor.id, name: actor.name };
    }
    item.status = status;
  } else if (completionNotes !== undefined) {
    item.completionNotes = completionNotes;
  }

  if (item.status === 'scheduled' && !item.scheduledFor) throw unprocessable('A scheduled record needs a date');
  return item.save();
}

export async function recommendFromAlert(workstation, alert) {
  const entry = PLAYBOOK[alert.rule];
  if (!entry || (alert.severity === 'info' && alert.rule !== 'long_uptime')) return null;
  const open = await Maintenance.exists({
    workstationId: workstation.workstationId,
    sourceRule: alert.rule,
    status: { $in: ['recommended', 'scheduled', 'in_progress'] }
  });
  if (open) return null;
  const [title, description, priority] = entry;
  return Maintenance.create({
    workstationId: workstation.workstationId,
    workstationName: workstation.name,
    title,
    description,
    priority: alert.severity === 'critical' ? 'high' : priority,
    status: 'recommended',
    source: 'rule',
    sourceRule: alert.rule
  });
}

export async function dismissRecommendations(workstationId, rule) {
  await Maintenance.updateMany(
    { workstationId, sourceRule: rule, status: 'recommended', source: 'rule' },
    { $set: { status: 'dismissed' } }
  );
}
