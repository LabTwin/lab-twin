import { connectionInfo, CONNECTION_HELP } from "../../utils/status.js";

export default function ConnectionBadge({ state, className = "" }) {
  const info = connectionInfo(state);
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${info.bg} ${info.text} ${className}`}
      title={CONNECTION_HELP[state]}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${info.dot}`} />
      {info.label}
    </span>
  );
}
