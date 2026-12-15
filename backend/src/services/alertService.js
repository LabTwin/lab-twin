import { Alert, Workstation } from '../models/index.js';
import { healthFromAlerts } from './health.js';
import { notifyAlert } from './emailService.js';
import { recommendFromAlert, dismissRecommendations } from './maintenanceService.js';
import { notFound, unprocessable } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

const OPEN = { open: true };

export async function reconcileAlerts(workstation, desired, ruleScope) {
  const open = await Alert.find({ workstationId: workstation.workstationId, ...OPEN, rule: { $in: ruleScope } });
  const byRule = new Map(open.map((a) => [a.rule, a]));
  const wanted = new Map(desired.map((d) => [d.rule, d]));

  for (const [rule, d] of wanted) {
    const existing = byRule.get(rule);
    if (!existing) {
      try {
        const created = await Alert.create({
          workstationId: workstation.workstationId,
          workstationName: workstation.name,
          rule,
          kind: d.kind || 'rule',
          severity: d.severity,
          title: d.title,
          message: d.message,
          metric: d.metric,
          value: Number.isFinite(d.value) ? d.value : undefined
        });
        await recommendFromAlert(workstation, created).catch((e) => logger.warn(`maintenance recommendation failed: ${e.message}`));
        await notifyAlert(created).catch((e) => logger.warn(`notify failed: ${e.message}`));
      } catch (err) {
        if (err.code !== 11000) throw err;
      }
    } else if (existing.severity !== d.severity || existing.message !== d.message) {
      existing.severity = d.severity;
      existing.title = d.title;
      existing.message = d.message;
      existing.value = Number.isFinite(d.value) ? d.value : existing.value;
      await existing.save();
    }
  }
  for (const [rule, a] of byRule) {
    if (wanted.has(rule)) continue;
    a.status = 'resolved';
    a.open = false;
    a.resolvedAt = new Date();
    a.autoResolved = true;
    await a.save();
    await dismissRecommendations(a.workstationId, rule).catch(() => {});
  }
}

export async function refreshHealth(workstationId) {
  const open = await Alert.find({ workstationId, ...OPEN, kind: 'rule' })
    .select('severity title')
    .lean();
  const health = { ...healthFromAlerts(open), updatedAt: new Date() };
  await Workstation.updateOne({ workstationId }, { $set: { health } });
  return health;
}

export function listAlerts({ status, severity, workstationId, limit }) {
  const filter = {};
  if (status === 'open') filter.open = true;
  else if (['active', 'acknowledged', 'resolved'].includes(status)) filter.status = status;
  if (severity) filter.severity = severity;
  if (workstationId) filter.workstationId = String(workstationId);
  const size = Math.min(Math.max(Number(limit) || 100, 1), 500);
  return Alert.find(filter).sort({ open: -1, raisedAt: -1 }).limit(size).lean();
}

export async function acknowledgeAlert(id, actor) {
  const alert = await Alert.findById(id);
  if (!alert) throw notFound('Alert not found');
  if (alert.status === 'resolved') throw unprocessable('This alert is already resolved');
  if (alert.status === 'active') {
    alert.status = 'acknowledged';
    alert.acknowledgedAt = new Date();
    alert.acknowledgedBy = { id: actor.id, name: actor.name };
    await alert.save();
  }
  return alert;
}

export async function resolveAlertManually(id, actor) {
  const alert = await Alert.findById(id);
  if (!alert) throw notFound('Alert not found');
  if (alert.status !== 'resolved') {
    alert.status = 'resolved';
    alert.open = false;
    alert.resolvedAt = new Date();
    alert.resolvedBy = { id: actor.id, name: actor.name };
    await alert.save();
    await dismissRecommendations(alert.workstationId, alert.rule).catch(() => {});
    await refreshHealth(alert.workstationId);
  }
  return alert;
}

export async function openAlertCounts() {
  const rows = await Alert.aggregate([{ $match: { open: true } }, { $group: { _id: '$severity', n: { $sum: 1 } } }]);
  return Object.fromEntries(rows.map((r) => [r._id, r.n]));
}
