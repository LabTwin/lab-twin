function color(percent, warn, crit) {
  if (percent >= crit) return "#c3503f";
  if (percent >= warn) return "#d97a3a";
  return "#428475";
}

export default function Meter({ percent, warn = 85, crit = 95 }) {
  const has = percent !== null && percent !== undefined && Number.isFinite(percent);
  return (
    <div
      className="h-2 rounded-full bg-cream-dim overflow-hidden"
      role="progressbar"
      aria-valuenow={has ? Math.round(percent) : undefined}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {has && (
        <div
          className="h-full rounded-full"
          style={{ width: `${Math.max(2, Math.min(100, percent))}%`, backgroundColor: color(percent, warn, crit) }}
        />
      )}
    </div>
  );
}
