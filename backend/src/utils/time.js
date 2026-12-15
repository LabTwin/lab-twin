const RANGES = { '1h': 3600, '6h': 6 * 3600, '24h': 24 * 3600, '7d': 7 * 86400, '30d': 30 * 86400 };
export const RANGE_KEYS = Object.keys(RANGES);

export const rangeSeconds = (key) => (typeof key === 'string' && Object.hasOwn(RANGES, key) ? RANGES[key] : null);

export function bucketMs(rangeSec, points, intervalSec = 10) {
  return Math.max(Math.ceil((rangeSec * 1000) / points), intervalSec * 1000);
}
