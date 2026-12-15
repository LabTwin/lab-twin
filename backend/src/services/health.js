export const STATUS_LABELS = { healthy: 'Healthy', watch: 'Keep watch', warning: 'Needs attention', critical: 'Critical' };

export function statusFromScore(score) {
  if (score >= 85) return 'healthy';
  if (score >= 65) return 'watch';
  if (score >= 45) return 'warning';
  return 'critical';
}

const BAND = { none: [85, 100], info: [65, 84], warning: [45, 64], critical: [0, 44] };

export function healthFromAlerts(alerts = []) {
  const worst = alerts.some((a) => a.severity === 'critical')
    ? 'critical'
    : alerts.some((a) => a.severity === 'warning')
      ? 'warning'
      : alerts.length
        ? 'info'
        : 'none';
  const [low, high] = BAND[worst];
  const score = Math.max(low, high - 4 * Math.max(alerts.length - 1, 0));
  return { score, status: statusFromScore(score), reasons: alerts.map((a) => a.title).slice(0, 8) };
}
