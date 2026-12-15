export function statusFromScoreKey(score) {
  if (score === null || score === undefined) return null;
  if (score >= 85) return "healthy";
  if (score >= 65) return "watch";
  if (score >= 45) return "warning";
  return "critical";
}
