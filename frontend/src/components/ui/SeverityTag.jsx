import { statusInfo, SEVERITY_TO_STATUS, SEVERITY_LABEL } from "../../utils/status.js";

const STYLES = {
  healthy: "bg-mint-light text-teal-dark",
  watch: "bg-amber-100 text-amber-800",
  warning: "bg-orange-100 text-orange-800",
  critical: "bg-red-100 text-red-700",
  none: "bg-cream-dim text-forest/50"
};

export default function SeverityTag({ level, kind = "health", className = "" }) {
  const key = kind === "alert" ? SEVERITY_TO_STATUS[level] : level;
  const info = statusInfo(key);
  const label = kind === "alert" ? SEVERITY_LABEL[level] || level : info.label;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${STYLES[info.key]} ${className}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
      {label}
    </span>
  );
}
