import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion.js";

const STATUS_COLOR = {
  healthy: "#428475",
  watch: "#d3a13a",
  warning: "#d97a3a",
  critical: "#c3503f"
};

export default function PcIcon({ status = null, size = 72, animated = false }) {
  const color = STATUS_COLOR[status] || "#a9b3ae";
  const reduced = usePrefersReducedMotion();

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <div className="absolute inset-0 rounded-full blur-xl opacity-25" style={{ background: color }} />
      <svg viewBox="0 0 64 64" width={size} height={size} className="relative">
        <rect x="7" y="9" width="50" height="33" rx="3.5" fill="#1A312C" />
        <rect x="11.5" y="13" width="41" height="25" rx="1.5" fill={color} fillOpacity="0.16" />
        <rect x="11.5" y="13" width="41" height="25" rx="1.5" fill="none" stroke={color} strokeWidth="1.6" />
        <circle cx="32" cy="25.5" r="4.2" fill={color}>
          {animated && !reduced && <animate attributeName="opacity" values="1;0.45;1" dur="1.8s" repeatCount="indefinite" />}
        </circle>
        <rect x="27" y="42" width="10" height="6" fill="#1A312C" />
        <rect x="17" y="48.5" width="30" height="4" rx="2" fill="#1A312C" />
        <circle cx="51.5" cy="37.5" r="1.3" fill={color} />
      </svg>
    </div>
  );
}
