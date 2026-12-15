import { computeConnection } from './connection.js';

export function serializeWorkstation(w, thresholds, now = Date.now()) {
  const o = typeof w.toObject === 'function' ? w.toObject() : w;
  const state = o.isDemo
    ? 'demo'
    : computeConnection({
        now,
        lastSyncAt: o.connection?.lastSyncAt,
        intervalSec: o.reportingIntervalSec,
        shutdownGraceful: o.connection?.shutdownGraceful,
        thresholds
      });
  return {
    id: o.workstationId,
    name: o.name,
    lab: o.lab,
    notes: o.notes,
    isDemo: Boolean(o.isDemo),
    hardware: o.hardware || {},
    agentVersion: o.agentVersion || null,
    reportingIntervalSec: o.reportingIntervalSec,
    connection: {
      state,
      lastSyncAt: o.connection?.lastSyncAt || null,
      lastSampleAt: o.connection?.lastSampleAt || null,
      lastBootAt: o.connection?.lastBootAt || null,
      lastShutdownAt: o.connection?.lastShutdownAt || null
    },
    agentError: o.agentError?.lastAt ? o.agentError : null,
    latest: o.latest || null,
    smart: o.latestSmart || null,
    health: {
      score: o.health?.score ?? null,
      status: o.health?.status ?? null,
      reasons: o.health?.reasons || [],
      updatedAt: o.health?.updatedAt || null
    },
    createdAt: o.createdAt
  };
}

export const serializeAlert = (a) => {
  const o = typeof a.toObject === 'function' ? a.toObject() : a;
  return {
    id: String(o._id),
    workstationId: o.workstationId,
    workstationName: o.workstationName,
    rule: o.rule,
    kind: o.kind,
    severity: o.severity,
    title: o.title,
    message: o.message,
    status: o.status,
    raisedAt: o.raisedAt,
    acknowledgedAt: o.acknowledgedAt || null,
    acknowledgedBy: o.acknowledgedBy?.name || null,
    resolvedAt: o.resolvedAt || null,
    resolvedBy: o.resolvedBy?.name || null,
    autoResolved: Boolean(o.autoResolved)
  };
};

export const serializeMaintenance = (m) => {
  const o = typeof m.toObject === 'function' ? m.toObject() : m;
  return {
    id: String(o._id),
    workstationId: o.workstationId,
    workstationName: o.workstationName,
    title: o.title,
    description: o.description,
    status: o.status,
    source: o.source,
    sourceRule: o.sourceRule || null,
    priority: o.priority,
    scheduledFor: o.scheduledFor || null,
    technician: o.technician?.id ? { id: o.technician.id, name: o.technician.name } : null,
    completedAt: o.completedAt || null,
    completionNotes: o.completionNotes || '',
    createdAt: o.createdAt,
    createdBy: o.createdBy?.name || null
  };
};
