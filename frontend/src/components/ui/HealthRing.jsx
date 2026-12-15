import { statusInfo } from "../../utils/status.js";

export default function HealthRing({ score, status, size = 88, strokeWidth = 8, label = "Health" }) {
  const info = statusInfo(score === null || score === undefined ? null : status);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const value = score === null || score === undefined ? 0 : Math.max(0, Math.min(100, score));
  const offset = circumference - (value / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-1" style={{ width: size }}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`${label}: ${score ?? "no data"}`}>
          <circle cx={size / 2} cy={size / 2} r={radius} stroke="#F5E9D3" strokeWidth={strokeWidth} fill="none" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={info.ring}
            strokeWidth={strokeWidth}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 0.8s ease" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display font-semibold text-forest text-lg leading-none">{score ?? "—"}</span>
          {score !== null && score !== undefined && <span className="text-[10px] text-forest/50 mt-0.5">/ 100</span>}
        </div>
      </div>
      {label && <span className="text-xs text-forest/60">{label}</span>}
    </div>
  );
}
