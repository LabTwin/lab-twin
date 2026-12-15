export function graceSeconds(intervalSec, thresholds) {
  const c = thresholds.connection;
  return Math.max(intervalSec * c.graceMultiplier, c.minGraceSec);
}

export function computeConnection({ now = Date.now(), lastSyncAt, intervalSec, shutdownGraceful, thresholds }) {
  if (!lastSyncAt) return 'waiting';
  if (shutdownGraceful) return 'offline';
  const age = (now - new Date(lastSyncAt).getTime()) / 1000;
  return age <= graceSeconds(intervalSec, thresholds) ? 'online' : 'disconnected';
}

export const CONNECTION_LABELS = {
  waiting: 'Waiting for data',
  online: 'Online',
  offline: 'Offline (shut down)',
  disconnected: 'Disconnected (lost contact)'
};
