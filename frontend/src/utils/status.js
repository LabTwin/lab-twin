export const STATUS = {
  healthy: { key: "healthy", label: "Healthy", text: "text-teal-dark", bg: "bg-mint-light", dot: "bg-teal", ring: "#428475" },
  watch: { key: "watch", label: "Keep watch", text: "text-amber-800", bg: "bg-amber-100", dot: "bg-amber-400", ring: "#d3a13a" },
  warning: {
    key: "warning",
    label: "Needs attention",
    text: "text-orange-800",
    bg: "bg-orange-100",
    dot: "bg-orange-400",
    ring: "#d97a3a"
  },
  critical: { key: "critical", label: "Critical", text: "text-red-800", bg: "bg-red-100", dot: "bg-red-500", ring: "#c3503f" }
};

export const NO_STATUS = {
  key: "none",
  label: "Waiting for data",
  text: "text-forest/50",
  bg: "bg-cream-dim",
  dot: "bg-forest/25",
  ring: "#a9b3ae"
};

export const statusInfo = (key) => STATUS[key] || NO_STATUS;

export const SEVERITY_TO_STATUS = { info: "watch", warning: "warning", critical: "critical" };
export const SEVERITY_LABEL = { info: "Info", warning: "Warning", critical: "Critical" };

export const CONNECTION = {
  online: { key: "online", label: "Online", dot: "bg-teal", text: "text-teal-dark", bg: "bg-mint-light" },
  offline: { key: "offline", label: "Offline", dot: "bg-forest/40", text: "text-forest/60", bg: "bg-cream-dim" },
  disconnected: { key: "disconnected", label: "Disconnected", dot: "bg-red-500", text: "text-red-700", bg: "bg-red-100" },
  waiting: { key: "waiting", label: "Waiting for data", dot: "bg-forest/25", text: "text-forest/45", bg: "bg-cream-dim" },
  demo: { key: "demo", label: "Demo example", dot: "bg-amber-400", text: "text-amber-800", bg: "bg-amber-100" }
};
export const connectionInfo = (state) => CONNECTION[state] || CONNECTION.waiting;

export const CONNECTION_HELP = {
  online: "The agent reported recently.",
  offline: "The agent reported a normal shutdown.",
  disconnected: "Contact was lost without a shutdown notice. The cause is unknown (network, power, crash, or the agent stopped).",
  waiting: "The computer is registered but has not sent any data yet.",
  demo: "Demonstration record, not a real computer."
};

export const SENSOR_STATUS_LABEL = {
  available: "Available",
  unavailable: "Unavailable",
  permission_denied: "Permission denied",
  sensor_error: "Sensor error",
  not_supported: "Not supported"
};

export const ALERT_KIND_LABEL = { rule: "Rule-based", anomaly: "Anomaly", ml: "ML prediction" };
